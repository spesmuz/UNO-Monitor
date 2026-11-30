@echo off
chcp 65001 >nul
title UNO Monitor — ngrok sozlash
cd /d "%~dp0"
echo.
echo   Pultni telefondan Wi-Fi'siz ochish uchun ngrok sozlanadi.
echo   Token: https://dashboard.ngrok.com/get-started/your-authtoken
echo   Manzil: https://dashboard.ngrok.com/domains  (masalan: shrimp-veneering-luxury.ngrok-free.dev)
echo.
set /p T=  Authtoken ni qo'ying (sichqoncha o'ng tugmasi - qo'yish) va Enter: 
set /p D=  Manzilni yozing va Enter: 
> ngrok.txt echo %T%
>> ngrok.txt echo %D%
echo.
echo   Saqlandi. UNO Monitor (qora oyna) ochiq bo'lsa, 1-2 daqiqada ulanadi.
echo   Qora oynada "Pult internet orqali: https://..." yozuvi chiqishi kerak.
echo.
pause
