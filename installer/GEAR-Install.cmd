@echo off
title Instalador de GEAR Launcher
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0GEAR-Install.ps1" %*
echo.
pause
