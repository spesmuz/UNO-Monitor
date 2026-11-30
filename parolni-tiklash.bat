@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Admin panel paroli o'chiriladi va barcha qurilmalar chiqariladi.
set /p OK=Davom etilsinmi? (ha/yo'q): 
if /i not "%OK%"=="ha" exit /b 0
node server.js --reset-password
echo Endi start.bat ni ishga tushiring va kompyuterda yangi parol o'rnating.
pause
