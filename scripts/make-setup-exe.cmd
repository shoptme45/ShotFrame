@echo off
setlocal
cd /d "%~dp0.."

echo Building ShotFrame Windows Setup Installer...
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
call npm.cmd run desktop:setup
if errorlevel 1 (
  echo.
  echo Build failed. Check the error above.
  pause
  exit /b 1
)

echo.
echo Setup installer created:
echo   %cd%\dist-desktop\ShotFrame-Setup-0.3.0-x64.exe
explorer.exe "%cd%\dist-desktop"
pause
