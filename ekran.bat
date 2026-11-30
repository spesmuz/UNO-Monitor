@echo off
chcp 65001 >nul
rem Zaldagi ekranni to'liq ekran (kiosk) rejimida ochadi.
rem Ikkinchi monitor ulangan bo'lsa — o'sha monitorda, bo'lmasa — shu monitorda.
cd /d "%~dp0"
set URL=http://localhost:8080/display
set X=0
for /f %%n in ('powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens.Count"') do set N=%%n
if not "%N%"=="1" for /f %%w in ('powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Width"') do set X=%%w
rem Dastur (start.bat) ishga tushishini kutamiz
for /l %%i in (1,1,30) do (
  powershell -NoProfile -Command "try { (New-Object Net.Sockets.TcpClient('127.0.0.1',8080)).Close(); exit 0 } catch { exit 1 }" >nul 2>nul && goto open
  timeout /t 2 >nul
)
:open
rem Oldingi (yopilgan, lekin orqa fonda qolgan) ekran oynasini to'liq yopamiz — aks holda yangisi ochilmaydi
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*uno-monitor-screen*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>nul
timeout /t 1 >nul
set CHROME="%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="%LocalAppData%\Google\Chrome\Application\chrome.exe"
set EDGE="%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist %CHROME% (
  start "" %CHROME% --kiosk --new-window --window-position=%X%,0 --autoplay-policy=no-user-gesture-required --no-first-run --disable-session-crashed-bubble --user-data-dir="%TEMP%\uno-monitor-screen" %URL%
) else (
  start "" %EDGE% --kiosk %URL% --edge-kiosk-type=fullscreen --window-position=%X%,0 --autoplay-policy=no-user-gesture-required --no-first-run --disable-session-crashed-bubble --user-data-dir="%TEMP%\uno-monitor-screen"
)
