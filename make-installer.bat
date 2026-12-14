@echo off
setlocal
title LostSky Client - Make Installer
cd /d "%~dp0"
if not exist "sources\package.json" (
  echo [!] The sources folder was not found. Run organize.bat once first.
  pause
  exit /b 1
)
set "SRC=%~dp0sources"
set "EXT=%LOCALAPPDATA%\LostSkyClientBuild"

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js was not found. Install Node 18+ from https://nodejs.org and run this again.
  pause
  exit /b 1
)

echo.
echo === Installing dependencies (needs internet) ===
echo They are kept in %LOCALAPPDATA%\LostSkyClientBuild, not in your project folder.
if not exist "%EXT%" mkdir "%EXT%"
copy /y "%SRC%\package.json" "%EXT%\" >nul
if exist "%SRC%\package-lock.json" copy /y "%SRC%\package-lock.json" "%EXT%\" >nul
cd /d "%EXT%"
call npm install
if errorlevel 1 goto :fail

rem link the modules into the project only while the build runs, then remove the link again
call :unlink
mklink /J "%SRC%\node_modules" "%EXT%\node_modules" >nul
if errorlevel 1 goto :fail

cd /d "%SRC%"
echo.
echo === Building launcher + installer ===
call node make-installer.js
if errorlevel 1 goto :fail
call :unlink

echo.
echo === Done! Your installer is in sources\dist\installer ===
start "" explorer "%SRC%\dist\installer"
pause
exit /b 0

:fail
call :unlink
echo.
echo [!] Failed. Scroll up to see the error.
pause
exit /b 1

:unlink
cd /d "%~dp0"
if not exist "%SRC%\node_modules" exit /b 0
rmdir "%SRC%\node_modules" >nul 2>nul
if not exist "%SRC%\node_modules" exit /b 0
echo Removing the old node_modules folder from the project, it lives outside now.
rmdir /s /q "%SRC%\node_modules"
exit /b 0
