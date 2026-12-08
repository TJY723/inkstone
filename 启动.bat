@echo off
setlocal
chcp 65001 >nul
title Novel Studio Pro
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\open-app.ps1" -Version V2 %*
set "NOVEL_LAUNCH_EXIT=%ERRORLEVEL%"
if not "%NOVEL_LAUNCH_EXIT%"=="0" (
    echo.
    echo Failed to open Novel Studio. Please read the error above.
    pause
)
exit /b %NOVEL_LAUNCH_EXIT%
