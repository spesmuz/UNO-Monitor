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
rem 8080-portni band qilib turgan eski UNO Monitor jarayonini yopish
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":8080 .*LISTENING"') do (
  echo Eski dastur yopilmoqda ^(PID %%p^)...
  taskkill /f /pid %%p >nul 2>nul
)
start "" cmd /c "timeout /t 3 >nul & start http://localhost:8080/control"
:run
node server.js
rem 42 — telefondan yangilandi, dasturni qayta ishga tushiramiz
if %errorlevel%==42 (
  echo Yangi versiya ishga tushirilmoqda...
  goto run
)
pause
