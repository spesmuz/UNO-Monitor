@echo off
chcp 65001 >nul
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\UNO Monitor.lnk" >nul 2>nul
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\UNO Ekran.lnk" >nul 2>nul
echo UNO Monitor endi avtomatik ishga tushmaydi.
pause
