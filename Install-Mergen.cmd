@echo off
rem Mergen OS - one-click installer (double-click). No administrator rights needed. See install.ps1 for every step.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
echo.
pause
