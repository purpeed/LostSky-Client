@echo off
setlocal
title LostSky Client - Move files into sources
cd /d "%~dp0"
echo Moving the launcher files into the sources folder...
echo.
if not exist "sources" mkdir "sources"
rem the old release.js is replaced by the new one that is already inside sources
if exist "release.js" del /q "release.js"

for %%I in (main.js preload.js splash-preload.js build.js make-installer.js package.json package-lock.json lostsky.ico lostsky.png servers.example.json core renderer build node_modules dist) do (
  if exist "%%I" (
    echo   moving %%I
    move "%%I" "sources\" >nul
    if errorlevel 1 (
      echo.
      echo [!] Could not move %%I. Close the launcher, any Explorer window showing it and your antivirus scan, then run this again.
      pause
      exit /b 1
    )
  )
)

if not exist "sources\package.json" (
  echo.
  echo [!] sources\package.json is missing. Is this the lostsky-updates folder?
  pause
  exit /b 1
)
echo.
echo Done. Next: delete this organize.bat, then double-click github-update.bat to publish.
pause
exit /b 0
