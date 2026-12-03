@echo off
chcp 65001 >nul
title UNO Monitor
cd /d "%~dp0"
rem Kompyuter yoqilganda ishga tushadi: dastur + zaldagi ekran (2-monitor) + pult (asosiy ekran)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js topilmadi. Uni https://nodejs.org saytidan yuklab o'rnating.
  pause
  exit /b 1
)
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":8080 .*LISTENING"') do taskkill /f /pid %%p >nul 2>nul
set UNO_AUTOSTART=1
:run
node server.js
set EC=%errorlevel%
rem Yangilanishdan keyin qayta ishga tushganda oynalar qayta ochilmaydi
set UNO_AUTOSTART=
if "%EC%"=="42" goto run
timeout /t 5 >nul
goto run
