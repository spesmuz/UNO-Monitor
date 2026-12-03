// UNO Monitor — kompyuter yoqilganda oynalarni o'zi ochadi (faqat Windows):
//   zaldagi ekran — ikkinchi monitorda, to'liq ekran (kiosk);
//   pult — asosiy ekranda, alohida ilova oynasida.
// autostart.bat orqali ishga tushganda (UNO_AUTOSTART=1) chaqiriladi.
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');

function findBrowser() {
  const e = process.env;
  const list = [
    [e.ProgramFiles, 'Google\\Chrome\\Application\\chrome.exe'],
    [e['ProgramFiles(x86)'], 'Google\\Chrome\\Application\\chrome.exe'],
    [e.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe'],
    [e['ProgramFiles(x86)'], 'Microsoft\\Edge\\Application\\msedge.exe'],
    [e.ProgramFiles, 'Microsoft\\Edge\\Application\\msedge.exe'],
  ];
  for (const [base, rel] of list) {
    if (!base) continue;
    const f = path.join(base, rel);
    if (fs.existsSync(f)) return f;
  }
  return '';
}

// Monitorlar ro'yxati: [{ primary, x, y, w, h }]
function screens() {
  const ps = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { '{0},{1},{2},{3},{4}' -f $_.Primary,$_.Bounds.X,$_.Bounds.Y,$_.Bounds.Width,$_.Bounds.Height }";
  const r = spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', windowsHide: true });
  return String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean).map((l) => {
    const [p, x, y, w, h] = l.split(',');
    return { primary: /true/i.test(p), x: +x, y: +y, w: +w, h: +h };
  });
}

// Oldingi (orqa fonda qolgan) shu profildagi oynalarni yopamiz
function killProfile(tag) {
  const ps = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${tag}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  spawnSync('powershell', ['-NoProfile', '-Command', ps], { windowsHide: true });
}

function open(bin, args) {
  const c = spawn(bin, args, { detached: true, stdio: 'ignore', windowsHide: false });
  c.unref();
}

function launchWindows(port) {
  if (process.platform !== 'win32') return;
  const bin = findBrowser();
  if (!bin) {
    console.log('  [!] Chrome yoki Edge topilmadi — ekran va pult avtomatik ochilmadi. Google Chrome o‘rnating.');
    return;
  }
  const tmp = os.tmpdir();
  const list = screens();
  const main = list.find((s) => s.primary) || { x: 0, y: 0, w: 1920, h: 1080 };
  const second = list.find((s) => !s.primary);
  const common = ['--no-first-run', '--disable-session-crashed-bubble', '--disable-features=Translate', '--autoplay-policy=no-user-gesture-required'];

  // 1) Zaldagi ekran — faqat ikkinchi monitor bo'lsa (aks holda asosiy ekranni to'sib qo'yadi)
  if (second) {
    killProfile('uno-monitor-screen');
    open(bin, [...common, '--kiosk', '--new-window', `--window-position=${second.x},${second.y}`, `--window-size=${second.w},${second.h}`,
      `--user-data-dir=${path.join(tmp, 'uno-monitor-screen')}`, `http://localhost:${port}/display`]);
    console.log(`  Zaldagi ekran ikkinchi monitorda ochildi (${second.w}×${second.h}).`);
  } else {
    console.log('  Ikkinchi monitor topilmadi — zaldagi ekran ochilmadi. Monitorni ulang va Win + P → «Расширить».');
  }

  // 2) Pult — asosiy ekranda alohida ilova oynasi
  killProfile('uno-monitor-pult');
  open(bin, [...common, `--app=http://localhost:${port}/control`, `--window-position=${main.x},${main.y}`, `--window-size=${main.w},${main.h}`, '--start-maximized',
    `--user-data-dir=${path.join(tmp, 'uno-monitor-pult')}`]);
  console.log('  Pult asosiy ekranda ochildi.');
}

module.exports = { launchWindows };
