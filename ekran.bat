@echo off
chcp 65001 >nul
rem Monitor ekranini ikkinchi monitorda to'liq ekran (kiosk) rejimida ochadi.
rem Asosiy monitoringiz kengligi 1920 bo'lmasa, X qiymatini o'zgartiring.
set X=1920
set URL=http://localhost:8080/display
set CHROME="%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
set EDGE="%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist %CHROME% (
  start "" %CHROME% --kiosk --new-window --window-position=%X%,0 --autoplay-policy=no-user-gesture-required --user-data-dir="%TEMP%\uno-monitor-screen" %URL%
) else (
  start "" %EDGE% --kiosk %URL% --edge-kiosk-type=fullscreen --window-position=%X%,0 --autoplay-policy=no-user-gesture-required --user-data-dir="%TEMP%\uno-monitor-screen"
)
