@echo off
chcp 65001 >nul
title UNO Monitor — o'rnatish
cd /d "%~dp0"
echo.
echo   UNO Monitor kompyuter yoqilganda avtomatik ishga tushadigan qilinadi.
echo.
powershell -NoProfile -Command "$s=New-Object -ComObject WScript.Shell; $l=$s.CreateShortcut([Environment]::GetFolderPath('Startup')+'\UNO Monitor.lnk'); $l.TargetPath='%~dp0start.bat'; $l.WorkingDirectory='%~dp0'; $l.WindowStyle=7; $l.Save()"
echo   [+] Dastur (start.bat) avtomatik ishga tushadi.
echo.
set /p E=  Zaldagi ekran ham avtomatik ochilsinmi? (ha/yo'q):
if /i "%E%"=="ha" (
  powershell -NoProfile -Command "$s=New-Object -ComObject WScript.Shell; $l=$s.CreateShortcut([Environment]::GetFolderPath('Startup')+'\UNO Ekran.lnk'); $l.TargetPath='%~dp0ekran.bat'; $l.WorkingDirectory='%~dp0'; $l.WindowStyle=7; $l.Save()"
  echo   [+] Ekran ham avtomatik ochiladi.
)
echo.
echo   Tayyor. Yangilanishlar ham avtomatik o'rnatiladi.
echo   Bekor qilish uchun: ornatishni-bekor-qilish.bat
echo.
pause
