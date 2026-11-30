@echo off
chcp 65001 >nul
title UNO Monitor
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js topilmadi. Uni https://nodejs.org saytidan yuklab o'rnating ^(LTS versiya^).
  pause
  exit /b 1
)
start "" http://localhost:8080/control
node server.js
pause
