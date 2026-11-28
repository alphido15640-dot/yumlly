@echo off
rem Starts the Yumlly API with the portable Node.js in .tools (no system install needed).
rem Double-click this file, or run it from any terminal. Keep the window open while testing.
setlocal
set "ROOT=%~dp0"
set "PATH=%ROOT%.tools\node;%PATH%"
set "npm_config_cache=%ROOT%.tools\npm-cache"
set "TEMP=%ROOT%.tools\tmp"
set "TMP=%ROOT%.tools\tmp"
if not exist "%ROOT%.tools\node\node.exe" (
  echo Portable Node.js not found in %ROOT%.tools\node
  pause
  exit /b 1
)
cd /d "%ROOT%server"
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do set "IP=%%a"
echo.
echo  Yumlly server starting. On your phone use:%IP%:4000
echo  (same Wi-Fi as this PC). Press Ctrl+C to stop.
echo.
"%ROOT%.tools\node\node.exe" "%ROOT%server\node_modules\tsx\dist\cli.mjs" src\index.ts
pause
