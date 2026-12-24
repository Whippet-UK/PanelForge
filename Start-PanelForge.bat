@echo off
setlocal
title PanelForge Telemetry Launcher

cd /d "%~dp0"
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo.
echo ========================================================
echo   PanelForge Telemetry - PC Sensor Panel Studio
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 goto :no_node

if not exist "%ROOT%\node_modules\tsx\package.json" goto :install_deps
if not exist "%ROOT%\node_modules\playwright-core\package.json" goto :install_deps
node -e "var fs=require('fs'),p=require('./package.json'),deps=Object.keys(Object.assign({},p.dependencies,p.devDependencies));process.exit(deps.every(function(d){return fs.existsSync('node_modules/'+d+'/package.json');})?0:1);" >nul 2>nul
if %errorlevel% equ 0 goto :deps_ok

:install_deps
echo [1/4] Missing or incomplete node_modules: installing packages from npm...
call npm install
if %errorlevel% equ 0 goto :deps_ok
echo   - Retrying with --legacy-peer-deps...
call npm install --legacy-peer-deps
if %errorlevel% neq 0 goto :npm_err

:deps_ok
echo [1/4] Node dependencies verified.

if not exist "%ROOT%\forge-webui\webui.bat" (
  if not exist "%ROOT%\forge-webui\webui-user.bat" goto :no_forge
)
if not exist "%ROOT%\forge-webui\webui-user.bat" (
  echo [2/4] Found forge-webui\webui.bat without webui-user.bat - recreating webui-user.bat...
  goto :write_forge_cfg
)
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:7860/sdapi/v1/samplers' -TimeoutSec 3; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; exit 1" >nul 2>nul
if %errorlevel% equ 0 goto :forge_running

if not exist "%ROOT%\forge-webui\pip-constraints.txt" goto :write_forge_cfg
findstr /c:"numpy>=1.26.4" "%ROOT%\forge-webui\pip-constraints.txt" >nul 2>nul
if %errorlevel% neq 0 goto :write_forge_cfg
findstr /c:"PIP_CONSTRAINT=" "%ROOT%\forge-webui\webui-user.bat" >nul 2>nul
if %errorlevel% neq 0 goto :write_forge_cfg
findstr /c:"--medvram-sdxl" "%ROOT%\forge-webui\webui-user.bat" >nul 2>nul
if %errorlevel% equ 0 goto :write_forge_cfg
goto :check_forge_venv

:write_forge_cfg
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

:check_forge_venv
set "REQ_FILE=%ROOT%\forge-webui\requirements_versions.txt"
if exist "%REQ_FILE%" powershell -NoProfile -Command "$p = $env:REQ_FILE; $c = Get-Content -LiteralPath $p -Raw; $u = $c -replace 'scikit-image==0\.21\.0', 'scikit-image==0.22.0' -replace 'numpy==1\.26\.2', 'numpy==1.26.4' -replace 'protobuf==3\.20\.0', 'protobuf==4.25.3' -replace 'open-clip-torch==2\.20\.0', 'open-clip-torch==2.24.0'; if ($u -ne $c) { Set-Content -LiteralPath $p -Value $u -NoNewline -Encoding Ascii; Write-Host '[2/4] Patched requirements_versions.txt [numpy==1.26.4, protobuf==4.25.3, scikit-image==0.22.0, open-clip-torch==2.24.0].' }"
if not exist "%ROOT%\forge-webui\venv\Scripts\python.exe" goto :start_forge_now
"%ROOT%\forge-webui\venv\Scripts\python.exe" -c "import importlib.metadata, pkg_resources, clip, skimage, numpy, google.protobuf; assert tuple(map(int, numpy.__version__.split('.')[:3])) >= (1, 26, 4) and int(google.protobuf.__version__.split('.')[0]) < 5 and tuple(map(int, importlib.metadata.version('open-clip-torch').split('.')[:2])) >= (2, 24)" >nul 2>nul
if %errorlevel% neq 0 goto :repair_forge_venv
powershell -NoProfile -Command "if (Test-Path ($env:ROOT + '\forge-webui\venv\Lib\site-packages\~*')) { exit 1 } else { exit 0 }"
if %errorlevel% equ 0 goto :start_forge_now

:repair_forge_venv
echo [2/4] Repairing Forge Python venv [cleaning ~temp dirs, numpy==1.26.4, protobuf==4.25.3, open-clip-torch==2.24.0, CLIP, scikit-image==0.22.0]...
powershell -NoProfile -Command "Get-ChildItem -LiteralPath ($env:ROOT + '\forge-webui\venv\Lib\site-packages') -Filter '~*' -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue"
"%ROOT%\forge-webui\venv\Scripts\python.exe" -c "import numpy" >nul 2>nul
if %errorlevel% neq 0 powershell -NoProfile -Command "Get-ChildItem -LiteralPath ($env:ROOT + '\forge-webui\venv\Lib\site-packages') -Filter 'numpy*' -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue"
set "PIP_CONSTRAINT=%ROOT%\forge-webui\pip-constraints.txt"
"%ROOT%\forge-webui\venv\Scripts\python.exe" -m pip install --upgrade --force-reinstall --no-deps --only-binary :all: "numpy==1.26.4"
"%ROOT%\forge-webui\venv\Scripts\python.exe" -m pip install --upgrade "setuptools<81" wheel "protobuf==4.25.3" "open-clip-torch==2.24.0"
"%ROOT%\forge-webui\venv\Scripts\python.exe" -m pip install --no-build-isolation https://github.com/openai/CLIP/archive/d50d76daa670286dd6cacf3bcd80b5e4823fc8e1.zip
"%ROOT%\forge-webui\venv\Scripts\python.exe" -m pip install --only-binary :all: "scikit-image==0.22.0"

:start_forge_now
echo [2/4] Starting local SD WebUI Forge API on http://127.0.0.1:7860 ...
start "SD WebUI Forge API" /D "%ROOT%\forge-webui" cmd /k webui-user.bat
powershell -NoProfile -Command "$cfgPath = Join-Path $env:ROOT 'forge-webui\config.json'; $forgeAutoLaunch = $true; if (Test-Path -LiteralPath $cfgPath) { try { $cfg = Get-Content -LiteralPath $cfgPath -Raw | ConvertFrom-Json; if ($null -ne $cfg.auto_launch_browser -and @('Disable','None','False','') -contains [string]$cfg.auto_launch_browser) { $forgeAutoLaunch = $false } } catch {} }; $deadline = [DateTime]::UtcNow.AddSeconds(180); $ready = $false; while ([DateTime]::UtcNow -lt $deadline) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:7860/sdapi/v1/samplers' -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ready = $true; break } } catch {}; Start-Sleep -Seconds 1 }; if ($ready) { if (-not $forgeAutoLaunch) { Start-Process 'http://127.0.0.1:7860' }; exit 0 }; exit 1"
if %errorlevel% neq 0 echo [ERROR] SD WebUI Forge did not become ready within 180 seconds. Check the 'SD WebUI Forge API' window for its startup error.
goto :open_browser

:forge_running
echo [2/4] SD WebUI Forge API already running on http://127.0.0.1:7860.
goto :open_browser

:no_forge
echo [2/4] SD WebUI Forge not found at "%ROOT%\forge-webui" - run Install-PanelForge.bat for SDXL rendering (or ensure Start-PanelForge.bat is inside the folder containing forge-webui).

:open_browser
if not exist "%ROOT%\server.ts" goto :missing_server
findstr /c:"Temporary bootstrap" "%ROOT%\server.ts" >nul 2>nul
if %errorlevel% equ 0 echo [WARN] server.ts appears to be an older bootstrap stub. Sync the latest PanelForge files into "%ROOT%" so server updates are preserved.
powershell -NoProfile -Command "$conns = @(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue); if ($conns.Count -eq 0) { exit 0 }; $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique; $stopped = $false; foreach ($ownerPid in $pids) { if ($ownerPid -le 0) { continue }; $proc = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue; if ($null -ne $proc -and $proc.ProcessName -ieq 'node') { try { Stop-Process -Id $ownerPid -Force -ErrorAction Stop; $stopped = $true } catch {} } else { $pname = if ($null -ne $proc) { $proc.ProcessName } else { 'Unknown' }; Write-Host ('[ERROR] Port 3000 is already in use by ' + $pname + ' [PID ' + $ownerPid + ']. Close that app and try again.'); exit 2 } }; if ($stopped) { for ($i=0; $i -lt 25; $i++) { Start-Sleep -Milliseconds 100; if (@(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue).Count -eq 0) { Write-Host '[3/4] Stopped previous PanelForge Node process on port 3000.'; exit 0 } }; Write-Host '[ERROR] Port 3000 remained busy after stopping previous Node process.'; exit 2 }; exit 0"
if %errorlevel% neq 0 goto :port_busy
echo [3/4] Waiting for PanelForge server on http://localhost:3000 ...
start "" /min powershell -NoProfile -Command "for ($i=0; $i -lt 90; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { Start-Process 'http://localhost:3000'; exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }"

echo [4/4] Starting PanelForge application server. Close this window to stop PanelForge.
echo.
call npm run dev
if %errorlevel% neq 0 echo [ERROR] PanelForge server exited with code %errorlevel%.
pause
exit /b 0

:port_busy
pause
exit /b 1

:missing_server
echo [ERROR] server.ts was not found in "%ROOT%".
echo Please make sure all PanelForge project files are extracted into %ROOT%.
pause
exit /b 1

:no_node
echo [ERROR] Node.js was not found on this PC.
echo Please run Install-PanelForge.bat or install Node.js LTS from https://nodejs.org/
pause
exit /b 1

:npm_err
echo [ERROR] npm install failed. Check your internet connection and try again.
pause
exit /b 1
