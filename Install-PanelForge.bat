@echo off
setlocal
title PanelForge Telemetry + Render Studio Installer

cd /d "%~dp0"
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "LOGFILE=%ROOT%\install-log.txt"
set "PRESENTMON_DIR=%ROOT%\tools\PresentMon"
set "PRESENTMON_FILE=%PRESENTMON_DIR%\PresentMon-2.6.1-x64.exe"
set "PRESENTMON_URL=https://github.com/GameTechDev/PresentMon/releases/download/v2.6.1/PresentMon-2.6.1-x64.exe"
set "PRESENTMON_SHA256=809C339627136CB618B1C702A330045614D90BED42A9A4C74F0D817D8142845A"

echo PanelForge Installer Run - %DATE% %TIME% > "%LOGFILE%"

cls
echo.
echo ============================================================================
echo   PanelForge Telemetry + Render Studio - Full Dependency Installer
echo   Install Folder : %ROOT%
echo   Target Profile : Option 2 - SD WebUI Forge + RealVisXL V4.0 Lightning
echo   Hardware Tune  : RTX 3070 Ti 8GB GDDR6X / Ryzen 5 5600X
echo   Log File       : %LOGFILE%
echo ============================================================================
echo.

REM ----------------------------------------------------------------------------
REM [1/7] Check System Runtimes: Node.js, Git, Python
REM ----------------------------------------------------------------------------
echo [1/7] Checking required system runtimes: Node.js, Git, Python...
echo [1/7] Checking runtimes >> "%LOGFILE%"

where node >nul 2>nul
if %errorlevel% equ 0 goto :has_node
echo   - Node.js NOT found. Source: https://nodejs.org/
where winget >nul 2>nul
if %errorlevel% neq 0 goto :missing_node_manual
echo   - Installing Node.js LTS via winget...
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
call :RefreshPath
where node >nul 2>nul
if %errorlevel% neq 0 goto :missing_node_manual
:has_node
for /f "tokens=*" %%v in ('node -v') do echo   [OK] Node.js %%v
echo   [OK] Node.js found >> "%LOGFILE%"

where git >nul 2>nul
if %errorlevel% equ 0 goto :has_git
echo   - Git NOT found. Source: https://git-scm.com/download/win
where winget >nul 2>nul
if %errorlevel% neq 0 goto :missing_git_manual
echo   - Installing Git via winget...
winget install -e --id Git.Git --accept-package-agreements --accept-source-agreements
call :RefreshPath
where git >nul 2>nul
if %errorlevel% neq 0 goto :missing_git_manual
:has_git
for /f "tokens=*" %%v in ('git --version') do echo   [OK] %%v
echo   [OK] Git found >> "%LOGFILE%"

where python >nul 2>nul
if %errorlevel% equ 0 goto :has_python
echo   - Python NOT found. Source: https://www.python.org/downloads/
where winget >nul 2>nul
if %errorlevel% neq 0 goto :missing_python_manual
echo   - Installing Python 3.10 via winget...
winget install -e --id Python.Python.3.10 --accept-package-agreements --accept-source-agreements
call :RefreshPath
where python >nul 2>nul
if %errorlevel% neq 0 goto :missing_python_manual
:has_python
for /f "tokens=*" %%v in ('python --version') do echo   [OK] %%v
echo   [OK] Python found >> "%LOGFILE%"
echo.

REM ----------------------------------------------------------------------------
REM [2/7] Install PanelForge Node.js Dependencies
REM ----------------------------------------------------------------------------
echo [2/7] Installing PanelForge Node.js dependencies...
echo   - Source      : https://registry.npmjs.org/ [package.json]
echo   - Destination : %ROOT%\node_modules
echo [2/7] Running npm install >> "%LOGFILE%"

if not exist "%ROOT%\package.json" goto :missing_pkg_json

call npm install
if %errorlevel% equ 0 goto :npm_ok

echo   - Standard npm install returned error %errorlevel%. Retrying with --legacy-peer-deps...
echo   - Retrying npm install --legacy-peer-deps >> "%LOGFILE%"
call npm install --legacy-peer-deps
if %errorlevel% neq 0 goto :npm_failed

:npm_ok
echo   [OK] npm packages installed.
echo   [OK] npm install succeeded >> "%LOGFILE%"
echo.

REM ----------------------------------------------------------------------------
REM [3/7] Clone or Update SD WebUI Forge
REM ----------------------------------------------------------------------------
echo [3/7] Setting up SD WebUI Forge engine...
echo   - Source      : https://github.com/lllyasviel/stable-diffusion-webui-forge.git
echo   - Destination : %ROOT%\forge-webui
echo [3/7] Setting up forge-webui >> "%LOGFILE%"

if exist "%ROOT%\forge-webui\webui.bat" goto :forge_exists
if exist "%ROOT%\forge-webui" rmdir /s /q "%ROOT%\forge-webui"

echo   - Cloning SD WebUI Forge from GitHub...
git clone --depth 1 https://github.com/lllyasviel/stable-diffusion-webui-forge.git "%ROOT%\forge-webui"
if %errorlevel% neq 0 goto :forge_clone_failed
goto :after_forge

:forge_exists
echo   - Existing SD WebUI Forge folder detected. Checking updates...
pushd "%ROOT%\forge-webui"
git checkout -- requirements_versions.txt >nul 2>nul
git pull --ff-only >> "%LOGFILE%" 2>&1
popd

:after_forge
if not exist "%ROOT%\forge-webui\webui.bat" goto :forge_missing_bat
echo   [OK] SD WebUI Forge ready.
echo   [OK] forge-webui ready >> "%LOGFILE%"
echo.

REM ----------------------------------------------------------------------------
REM [4/7] Download RealVisXL V4.0 Lightning [~6.46 GB SDXL Checkpoint]
REM ----------------------------------------------------------------------------
set "MODEL_DIR=%ROOT%\forge-webui\models\Stable-diffusion"
set "MODEL_FILE=%MODEL_DIR%\RealVisXL_V4.0_Lightning.safetensors"
set "MODEL_URL=https://huggingface.co/SG161222/RealVisXL_V4.0_Lightning/resolve/main/RealVisXL_V4.0_Lightning.safetensors"

if not exist "%MODEL_DIR%" mkdir "%MODEL_DIR%"

echo [4/7] Checking RealVisXL V4.0 Lightning SDXL Checkpoint [~6.46 GB]...
echo   - Source      : %MODEL_URL%
echo   - Destination : %MODEL_FILE%
echo [4/7] Checking model %MODEL_FILE% >> "%LOGFILE%"

powershell -NoProfile -Command "if ((Test-Path -LiteralPath $env:MODEL_FILE) -and ((Get-Item -LiteralPath $env:MODEL_FILE).Length -ge 6000000000)) { exit 0 } else { exit 1 }"
if %errorlevel% equ 0 goto :model_already_ok

echo   - Downloading RealVisXL_V4.0_Lightning.safetensors [~6.46 GB] from Hugging Face...
echo   - Resume is enabled. Please wait until 100%% completes...
curl.exe -L -C - --retry 5 --retry-delay 5 --progress-bar -o "%MODEL_FILE%" "%MODEL_URL%"
if %errorlevel% equ 0 goto :verify_downloaded_model

echo   - curl returned exit code %errorlevel%. Retrying download via PowerShell BITS/WebRequest...
powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri $env:MODEL_URL -OutFile $env:MODEL_FILE"

:verify_downloaded_model
powershell -NoProfile -Command "if ((Test-Path -LiteralPath $env:MODEL_FILE) -and ((Get-Item -LiteralPath $env:MODEL_FILE).Length -ge 6000000000)) { exit 0 } else { exit 1 }"
if %errorlevel% neq 0 goto :model_failed

:model_already_ok
powershell -NoProfile -Command "$f = Get-Item -LiteralPath $env:MODEL_FILE; Write-Host ('  [OK] RealVisXL_V4.0_Lightning.safetensors verified - ' + [math]::Round($f.Length / 1GB, 2) + ' GB')"
echo   [OK] Model verified >> "%LOGFILE%"
echo.

REM ----------------------------------------------------------------------------
REM [5/7] Configure Forge API & Optional InsightFace / ReActor Extension
REM ----------------------------------------------------------------------------
echo [5/7] Configuring SD WebUI Forge for PanelForge API and RTX 3070 Ti 8GB...
echo   - Writing %ROOT%\forge-webui\pip-constraints.txt [setuptools^<81, numpy^>=1.26.4^<2, protobuf^<5]
echo   - Writing %ROOT%\forge-webui\webui-user.bat
echo [5/7] Writing pip-constraints.txt and webui-user.bat >> "%LOGFILE%"

> "%ROOT%\forge-webui\pip-constraints.txt" echo setuptools^<81
>> "%ROOT%\forge-webui\pip-constraints.txt" echo numpy^>=1.26.4,^<2
>> "%ROOT%\forge-webui\pip-constraints.txt" echo protobuf^>=3.20.2,^<5

> "%ROOT%\forge-webui\webui-user.bat" echo @echo off
>> "%ROOT%\forge-webui\webui-user.bat" echo set PYTHON=
>> "%ROOT%\forge-webui\webui-user.bat" echo set GIT=
>> "%ROOT%\forge-webui\webui-user.bat" echo set VENV_DIR=
>> "%ROOT%\forge-webui\webui-user.bat" echo set PIP_CONSTRAINT=%%~dp0pip-constraints.txt
>> "%ROOT%\forge-webui\webui-user.bat" echo set COMMANDLINE_ARGS=--api --cors-allow-origins=* --xformers --skip-python-version-check
>> "%ROOT%\forge-webui\webui-user.bat" echo call webui.bat

set "REQ_FILE=%ROOT%\forge-webui\requirements_versions.txt"
if exist "%REQ_FILE%" powershell -NoProfile -Command "$p = $env:REQ_FILE; $c = Get-Content -LiteralPath $p -Raw; $u = $c -replace 'scikit-image==0\.21\.0', 'scikit-image==0.22.0' -replace 'numpy==1\.26\.2', 'numpy==1.26.4' -replace 'protobuf==3\.20\.0', 'protobuf==4.25.3' -replace 'open-clip-torch==2\.20\.0', 'open-clip-torch==2.24.0'; if ($u -ne $c) { Set-Content -LiteralPath $p -Value $u -NoNewline -Encoding Ascii; Write-Host '  [OK] Patched requirements_versions.txt [numpy==1.26.4, protobuf==4.25.3, scikit-image==0.22.0, open-clip-torch==2.24.0].' }"

if not exist "%ROOT%\forge-webui\venv\Scripts\python.exe" goto :venv_patch_done
"%ROOT%\forge-webui\venv\Scripts\python.exe" -c "import importlib.metadata, pkg_resources, clip, skimage, numpy, google.protobuf; assert tuple(map(int, numpy.__version__.split('.')[:3])) >= (1, 26, 4) and int(google.protobuf.__version__.split('.')[0]) < 5 and tuple(map(int, importlib.metadata.version('open-clip-torch').split('.')[:2])) >= (2, 24)" >nul 2>nul
if %errorlevel% neq 0 goto :repair_install_venv
powershell -NoProfile -Command "if (Test-Path ($env:ROOT + '\forge-webui\venv\Lib\site-packages\~*')) { exit 1 } else { exit 0 }"
if %errorlevel% equ 0 goto :venv_patch_done

:repair_install_venv
echo   - Repairing existing Python venv [cleaning ~temp dirs, numpy==1.26.4, protobuf==4.25.3, open-clip-torch==2.24.0, CLIP, scikit-image==0.22.0]...
powershell -NoProfile -Command "Get-ChildItem -LiteralPath ($env:ROOT + '\forge-webui\venv\Lib\site-packages') -Filter '~*' -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue"
"%ROOT%\forge-webui\venv\Scripts\python.exe" -c "import numpy" >nul 2>nul
if %errorlevel% neq 0 powershell -NoProfile -Command "Get-ChildItem -LiteralPath ($env:ROOT + '\forge-webui\venv\Lib\site-packages') -Filter 'numpy*' -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue"
set "PIP_CONSTRAINT=%ROOT%\forge-webui\pip-constraints.txt"
"%ROOT%\forge-webui\venv\Scripts\python.exe" -m pip install --upgrade --force-reinstall --no-deps --only-binary :all: "numpy==1.26.4"
"%ROOT%\forge-webui\venv\Scripts\python.exe" -m pip install --upgrade "setuptools<81" wheel "protobuf==4.25.3" "open-clip-torch==2.24.0"
"%ROOT%\forge-webui\venv\Scripts\python.exe" -m pip install --no-build-isolation https://github.com/openai/CLIP/archive/d50d76daa670286dd6cacf3bcd80b5e4823fc8e1.zip
"%ROOT%\forge-webui\venv\Scripts\python.exe" -m pip install --only-binary :all: "scikit-image==0.22.0"
:venv_patch_done

if exist "%ROOT%\forge-webui\extensions\sd-webui-reactor\.git" goto :reactor_already_ok

echo.
set "INSTALL_REACTOR=N"
set /p "INSTALL_REACTOR=Install optional ReActor InsightFace extension from Codeberg? [Y/N]: "
if /i not "%INSTALL_REACTOR%"=="Y" goto :skip_reactor

if exist "%ROOT%\forge-webui\extensions\sd-webui-reactor" rmdir /s /q "%ROOT%\forge-webui\extensions\sd-webui-reactor"
echo   - Source      : https://codeberg.org/Gourieff/sd-webui-reactor.git
echo   - Destination : %ROOT%\forge-webui\extensions\sd-webui-reactor
git clone --depth 1 https://codeberg.org/Gourieff/sd-webui-reactor.git "%ROOT%\forge-webui\extensions\sd-webui-reactor"
if %errorlevel% neq 0 echo   [WARN] Optional ReActor clone failed. Continuing without it.
goto :after_reactor

:reactor_already_ok
echo   [OK] ReActor InsightFace extension already installed.
goto :after_reactor

:skip_reactor
echo   - Skipped optional ReActor extension.

:after_reactor
echo.

REM ----------------------------------------------------------------------------
REM [5/7] Ensure the verified PresentMon FPS capture tool is available
REM ----------------------------------------------------------------------------
echo [5/7] Checking PresentMon 2.6.1 x64 FPS capture tool...
echo   - Source      : %PRESENTMON_URL%
echo   - Destination : %PRESENTMON_FILE%
echo [5/7] Checking PresentMon 2.6.1 x64 >> "%LOGFILE%"

if not exist "%PRESENTMON_DIR%" mkdir "%PRESENTMON_DIR%"
powershell -NoProfile -Command "$f=$env:PRESENTMON_FILE; $expected=$env:PRESENTMON_SHA256; if ((Test-Path -LiteralPath $f) -and ((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash -eq $expected) -and ((Get-AuthenticodeSignature -LiteralPath $f).Status -eq 'Valid')) { exit 0 } else { exit 1 }"
if %errorlevel% equ 0 goto :presentmon_ok

echo   - Downloading the official PresentMon 2.6.1 x64 release...
curl.exe -L --fail --retry 3 --retry-delay 2 --progress-bar -o "%PRESENTMON_FILE%" "%PRESENTMON_URL%"
if %errorlevel% neq 0 goto :presentmon_failed

powershell -NoProfile -Command "$f=$env:PRESENTMON_FILE; $expected=$env:PRESENTMON_SHA256; if (!(Test-Path -LiteralPath $f)) { exit 1 }; if ((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash -ne $expected) { exit 1 }; if ((Get-AuthenticodeSignature -LiteralPath $f).Status -ne 'Valid') { exit 1 }; exit 0"
if %errorlevel% neq 0 goto :presentmon_failed

:presentmon_ok
echo   [OK] PresentMon 2.6.1 x64 SHA-256 and Authenticode signature verified.
echo   [OK] PresentMon verified >> "%LOGFILE%"
echo.
goto :presentmon_done

:presentmon_failed
echo [ERROR] PresentMon 2.6.1 download or integrity verification failed.
echo         Download from: %PRESENTMON_URL%
echo         Save to: %PRESENTMON_FILE%
echo [ERROR] PresentMon download or verification failed >> "%LOGFILE%"
goto :fail_exit

:presentmon_done

REM ----------------------------------------------------------------------------
REM [5b/7] Install Python Voice Sidecar Packages [CPU-only Kokoro TTS + Whisper]
REM ----------------------------------------------------------------------------
echo [5b/7] Checking Jinky local voice Python packages [kokoro-onnx, faster-whisper, numpy]...
echo   - Source      : https://pypi.org/ [pip install only; pre-downloaded models stay in models\voice]
echo [5b/7] Checking voice pip packages >> "%LOGFILE%"

set "VOICE_PY=python"
python --version >nul 2>nul
if %errorlevel% equ 0 goto :check_voice_imports
py -3 --version >nul 2>nul
if %errorlevel% neq 0 goto :voice_pip_warn
set "VOICE_PY=py -3"

:check_voice_imports
%VOICE_PY% -c "import kokoro_onnx, faster_whisper, numpy" >nul 2>nul
if %errorlevel% equ 0 goto :voice_pip_ok

echo   - Installing kokoro-onnx, faster-whisper, and numpy via %VOICE_PY%...
%VOICE_PY% -m pip install --upgrade kokoro-onnx faster-whisper numpy >> "%LOGFILE%" 2>&1
if %errorlevel% neq 0 goto :voice_pip_warn
%VOICE_PY% -c "import kokoro_onnx, faster_whisper, numpy" >nul 2>nul
if %errorlevel% equ 0 goto :voice_pip_ok

:voice_pip_warn
echo   [WARN] Voice pip installation returned error %errorlevel%. Jinky text chat will still work normally.
echo   [WARN] Voice pip install failed >> "%LOGFILE%"
goto :voice_pip_done

:voice_pip_ok
echo   [OK] Python voice packages verified [kokoro-onnx, faster-whisper, numpy].
echo   [OK] Voice pip packages ready >> "%LOGFILE%"

:voice_pip_done
echo.

REM ----------------------------------------------------------------------------
REM [6/7] Strict Pre-Launch Verification of ALL Required Files & Packages
REM ----------------------------------------------------------------------------
echo [6/7] Running final verification of every required file and dependency...
echo ============================================================================
set "ALL_OK=1"

if exist "%ROOT%\package.json" goto :v_pkg_ok
echo   [MISSING] package.json
set "ALL_OK=0"
goto :v_pkg_done
:v_pkg_ok
echo   [OK] package.json
:v_pkg_done

if exist "%ROOT%\node_modules\tsx\package.json" goto :v_tsx_ok
echo   [MISSING] node_modules\tsx
set "ALL_OK=0"
goto :v_tsx_done
:v_tsx_ok
echo   [OK] node_modules\tsx
:v_tsx_done

if exist "%ROOT%\node_modules\express\package.json" goto :v_exp_ok
echo   [MISSING] node_modules\express
set "ALL_OK=0"
goto :v_exp_done
:v_exp_ok
echo   [OK] node_modules\express
:v_exp_done

if exist "%ROOT%\node_modules\vite\package.json" goto :v_vite_ok
echo   [MISSING] node_modules\vite
set "ALL_OK=0"
goto :v_vite_done
:v_vite_ok
echo   [OK] node_modules\vite
:v_vite_done

if exist "%ROOT%\node_modules\@google\genai\package.json" goto :v_genai_ok
echo   [MISSING] node_modules\@google\genai
set "ALL_OK=0"
goto :v_genai_done
:v_genai_ok
echo   [OK] node_modules\@google\genai
:v_genai_done

if exist "%ROOT%\node_modules\playwright-core\package.json" goto :v_pw_ok
echo   [MISSING] node_modules\playwright-core
set "ALL_OK=0"
goto :v_pw_done
:v_pw_ok
echo   [OK] node_modules\playwright-core
:v_pw_done

if exist "%ROOT%\forge-webui\webui.bat" goto :v_webui_ok
echo   [MISSING] forge-webui\webui.bat
set "ALL_OK=0"
goto :v_webui_done
:v_webui_ok
echo   [OK] forge-webui\webui.bat
:v_webui_done

if exist "%ROOT%\forge-webui\webui-user.bat" goto :v_userbat_ok
echo   [MISSING] forge-webui\webui-user.bat
set "ALL_OK=0"
goto :v_userbat_done
:v_userbat_ok
echo   [OK] forge-webui\webui-user.bat
:v_userbat_done

powershell -NoProfile -Command "if ((Test-Path -LiteralPath $env:MODEL_FILE) -and ((Get-Item -LiteralPath $env:MODEL_FILE).Length -ge 6000000000)) { exit 0 } else { exit 1 }"
if %errorlevel% equ 0 goto :v_model_ok
echo   [MISSING] RealVisXL_V4.0_Lightning.safetensors [missing or under 6.0 GB]
set "ALL_OK=0"
goto :v_model_done
:v_model_ok
powershell -NoProfile -Command "$f = Get-Item -LiteralPath $env:MODEL_FILE; Write-Host ('  [OK] RealVisXL_V4.0_Lightning.safetensors - ' + [math]::Round($f.Length / 1GB, 2) + ' GB')"
:v_model_done

if exist "%PRESENTMON_FILE%" goto :v_presentmon_ok
echo   [MISSING] tools\PresentMon\PresentMon-2.6.1-x64.exe
set "ALL_OK=0"
goto :v_presentmon_done
:v_presentmon_ok
echo   [OK] tools\PresentMon\PresentMon-2.6.1-x64.exe
:v_presentmon_done

if exist "%ROOT%\forge-webui\extensions\sd-webui-reactor\.git" goto :v_reactor_ok
echo   [--] Optional ReActor extension not installed
goto :v_reactor_done
:v_reactor_ok
echo   [OK] Optional ReActor InsightFace extension installed
:v_reactor_done

if exist "%ROOT%\tools\jinky_voice_sidecar.py" goto :v_voice_script_ok
echo   [--] Optional tools\jinky_voice_sidecar.py not present
goto :v_voice_script_done
:v_voice_script_ok
echo   [OK] tools\jinky_voice_sidecar.py
:v_voice_script_done

if not exist "%ROOT%\models\voice\kokoro-v1.0.onnx" goto :v_voice_models_missing
if not exist "%ROOT%\models\voice\voices-v1.0.bin" goto :v_voice_models_missing
echo   [OK] Pre-downloaded Kokoro voice files [models\voice\kokoro-v1.0.onnx + voices-v1.0.bin]
goto :v_voice_models_done
:v_voice_models_missing
echo   [--] Optional Kokoro voice weights not found in models\voice\ [text chat works without them]
:v_voice_models_done

echo ============================================================================
if not "%ALL_OK%"=="1" goto :verify_failed

echo.
echo [7/7] ALL REQUIRED FILES CONFIRMED DOWNLOADED AND VERIFIED!
echo [7/7] Verification passed >> "%LOGFILE%"
echo.
echo   Note: On the very first launch of SD WebUI Forge, it will build its local
echo   Python virtual environment inside forge-webui\venv and install CUDA packages.
echo.

set "LAUNCH_NOW=Y"
echo ----------------------------------------------------------------------------
set /p "LAUNCH_NOW=Launch SD WebUI Forge + PanelForge Telemetry now? [Y/N, default Y]: "
if /i not "%LAUNCH_NOW%"=="Y" goto :exit_no_launch

echo.
echo Handing off to Start-PanelForge.bat [launches SD WebUI Forge + PanelForge Telemetry]...
call "%ROOT%\Start-PanelForge.bat"
pause
exit /b 0

:exit_no_launch
echo.
echo Installation complete. Double-click Start-PanelForge.bat anytime to launch.
pause
exit /b 0

REM ----------------------------------------------------------------------------
REM Subroutines & Error Handlers
REM ----------------------------------------------------------------------------
:RefreshPath
for /f "delims=" %%P in ('powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"') do set "PATH=%%P"
exit /b 0

:missing_node_manual
echo [ERROR] Node.js is required. Install Node.js LTS from https://nodejs.org/ and re-run.
echo [ERROR] Node.js missing >> "%LOGFILE%"
goto :fail_exit

:missing_git_manual
echo [ERROR] Git is required. Install Git from https://git-scm.com/download/win and re-run.
echo [ERROR] Git missing >> "%LOGFILE%"
goto :fail_exit

:missing_python_manual
echo [ERROR] Python is required. Install Python 3.10+ from https://www.python.org/downloads/ and re-run.
echo [ERROR] Python missing >> "%LOGFILE%"
goto :fail_exit

:missing_pkg_json
echo [ERROR] package.json was not found in "%ROOT%".
echo [ERROR] Missing package.json >> "%LOGFILE%"
goto :fail_exit

:npm_failed
echo [ERROR] npm install failed. Check network connection and retry.
echo [ERROR] npm install failed >> "%LOGFILE%"
goto :fail_exit

:forge_clone_failed
echo [ERROR] git clone of SD WebUI Forge failed. Check network connection or Git config.
echo [ERROR] git clone failed >> "%LOGFILE%"
goto :fail_exit

:forge_missing_bat
echo [ERROR] forge-webui\webui.bat was not found after clone.
echo [ERROR] Missing webui.bat >> "%LOGFILE%"
goto :fail_exit

:model_failed
echo [ERROR] RealVisXL_V4.0_Lightning.safetensors failed verification [missing or under 6.0 GB].
echo         Download manually from: %MODEL_URL%
echo         Save it to: %MODEL_DIR%
echo [ERROR] Model download failed >> "%LOGFILE%"
goto :fail_exit

:verify_failed
echo [ERROR] Pre-launch verification failed. Check the [MISSING] lines above.
echo [ERROR] Verification failed >> "%LOGFILE%"
goto :fail_exit

:fail_exit
echo.
echo Installer stopped because a required step did not complete.
echo Full log saved at: %LOGFILE%
pause
exit /b 1
