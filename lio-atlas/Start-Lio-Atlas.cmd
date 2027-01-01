@echo off
setlocal
cd /d "%~dp0"
set "LIO_NODE=node"
where node.exe >nul 2>nul || set "LIO_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
"%LIO_NODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo Please install Node.js 20 or newer from nodejs.org and try again.
  pause
  exit /b 1
)
echo Keep this window open while you use Lio Atlas. Press Ctrl+C to stop.
"%LIO_NODE%" scripts\serve.mjs . --open-city
if errorlevel 1 pause
