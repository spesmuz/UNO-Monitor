@echo off
chcp 65001 >nul
title UNO Monitor — o'rnatish
cd /d "%~dp0"
echo.
echo   UNO Monitor kompyuter yoqilganda avtomatik ishga tushadigan qilinadi.
echo.
powershell -NoProfile -Command "$s=New-Object -ComObject WScript.Shell; $l=$s.CreateShortcut([Environment]::GetFolderPath('Startup')+'\UNO Monitor.lnk'); $l.TargetPath='%~dp0start.bat'; $l.WorkingDirectory='%~dp0'; $l.WindowStyle=7; $l.Save()"
echo   [+] Dastur (start.bat) avtomatik ishga tushadi.
rem Telefon Wi-Fi orqali ulana olishi uchun Windows brandmauerida 8080-portni ochamiz
netsh advfirewall firewall delete rule name="UNO Monitor" >nul 2>nul
netsh advfirewall firewall add rule name="UNO Monitor" dir=in action=allow protocol=TCP localport=8080 profile=any >nul 2>nul
if errorlevel 1 (
  echo   [!] Brandmauer ruxsati qo'shilmadi: ornatish.bat ni o'ng tugma - "Запуск от имени администратора" bilan oching.
) else (
  echo   [+] Telefon Wi-Fi orqali ulana oladi ^(brandmauer ruxsati qo'shildi^).
)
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
