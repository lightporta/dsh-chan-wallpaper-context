@echo off
setlocal
set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
set "ELECTRON_RUN_AS_NODE="
set "DSH_CHAN_PET_APP_DIR=%APP_DIR%"

if exist "%APP_DIR%\runtime\electron.exe" (
  start "" "%APP_DIR%\runtime\electron.exe" "%APP_DIR%\electron-main.cjs"
  exit /b 0
)
if exist "%APPDATA%\dsh-chan-wallpaper-context-pet\electron\electron.exe" (
  start "" "%APPDATA%\dsh-chan-wallpaper-context-pet\electron\electron.exe" "%APP_DIR%\electron-main.cjs"
  exit /b 0
)
where electron >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  start "" electron "%APP_DIR%\electron-main.cjs"
  exit /b 0
)
echo [dsh-chan-pet] Electron runtime not found. Run `npx electron "%APP_DIR%\electron-main.cjs"` or download the prepackaged Windows zip from GitHub Releases.
pause
exit /b 1
