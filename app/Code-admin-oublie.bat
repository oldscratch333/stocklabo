@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0outils\arreter.ps1" >nul
"%~dp0runtime\node.exe" --no-warnings server.js --reset-admin
pause
