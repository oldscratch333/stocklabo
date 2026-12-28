@echo off
chcp 65001 >nul
title Stock Labo
cd /d "%~dp0"
"%~dp0runtime\node.exe" --no-warnings server.js
echo.
echo  Stock Labo sest arrete.
pause
