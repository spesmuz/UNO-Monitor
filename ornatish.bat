@echo off
chcp 65001 >nul
title UNO Monitor — o'rnatish
cd /d "%~dp0"
echo.
echo   Kompyuter yoqilganda:
echo     - dastur o'zi ishga tushadi,
echo     - zaldagi ekran ikkinchi monitorda to'liq ekranda ochiladi,
echo     - pult asosiy ekranda ochiladi.
echo.
rem Eski yorliqlarni olib tashlaymiz
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\UNO Monitor.lnk" >nul 2>nul
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\UNO Ekran.lnk" >nul 2>nul
powershell -NoProfile -Command "$s=New-Object -ComObject WScript.Shell; $l=$s.CreateShortcut([Environment]::GetFolderPath('Startup')+'\UNO Monitor.lnk'); $l.TargetPath='%~dp0autostart.bat'; $l.WorkingDirectory='%~dp0'; $l.WindowStyle=7; $l.Save()"
echo   [+] Avtomatik ishga tushirish sozlandi.
rem Telefon Wi-Fi orqali ulana olishi uchun Windows brandmauerida 8080-portni ochamiz
netsh advfirewall firewall delete rule name="UNO Monitor" >nul 2>nul
netsh advfirewall firewall add rule name="UNO Monitor" dir=in action=allow protocol=TCP localport=8080 profile=any >nul 2>nul
if errorlevel 1 (
  echo   [!] Brandmauer ruxsati qo'shilmadi: ornatish.bat ni o'ng tugma - "Запуск от имени администратора" bilan oching.
) else (
  echo   [+] Telefon Wi-Fi orqali ulana oladi.
)
echo.
echo   Muhim: ikkinchi monitor ulangan bo'lsa, Win + P ni bosib "Расширить" ni tanlang.
echo   Kompyuter uxlab qolmasligi uchun: Параметры - Система - Питание - Сон - Никогда.
echo.
echo   Tayyor. Kompyuterni qayta yoqib ko'ring.
echo   Bekor qilish uchun: ornatishni-bekor-qilish.bat
echo.
pause
