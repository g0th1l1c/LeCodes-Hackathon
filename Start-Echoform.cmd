@echo off
setlocal
cd /d "%~dp0"
set "ECHOFORM_NODE=node"
where node >nul 2>nul
if errorlevel 1 (
  if not exist ".lecodes\node-path.txt" goto setup
  set /p ECHOFORM_NODE=<".lecodes\node-path.txt"
)
if not exist "node_modules\lecodes-cli\dist\index.js" goto setup
"%ECHOFORM_NODE%" "scripts\dev.mjs" %*
if errorlevel 1 pause
exit /b
:setup
echo Install Node.js with npm, then run npm ci in this folder.
pause
exit /b 1
