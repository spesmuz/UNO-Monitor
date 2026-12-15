// UNO Monitor — mehmonlar mobil internet orqali ham surat yuklashi uchun Cloudflare tunneli.
// Cloudflare'ning bepul "quick tunnel" xizmati: hisob ochish shart emas, manzil https://....trycloudflare.com bo'ladi.
// Internetdan faqat mehmonlar sahifasi ochiladi (server.js da cheklangan).
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const RELEASE = 'https://github.com/cloudflare/cloudflared/releases/latest/download/';
const URL_RE = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/i; // api.trycloudflare.com — xato xabarlaridagi manzil, tunnel emas

function binaryInfo(binDir) {
  if (process.env.CLOUDFLARED_BIN) return { file: process.env.CLOUDFLARED_BIN };
  const arch = process.arch;
  if (process.platform === 'win32') {
    return { file: path.join(binDir, 'cloudflared.exe'), url: RELEASE + `cloudflared-windows-${arch === 'ia32' ? '386' : 'amd64'}.exe` };
  }
  if (process.platform === 'linux') {
    return { file: path.join(binDir, 'cloudflared'), url: RELEASE + `cloudflared-linux-${arch === 'arm64' ? 'arm64' : 'amd64'}` };
  }
  // macOS: "brew install cloudflared" bilan o'rnatilgan bo'lsa ishlatiladi
  const which = spawnSync('which', ['cloudflared'], { encoding: 'utf8' });
  return { file: (which.stdout || '').trim() || 'cloudflared' };
}

function createTunnel({ root, port, onChange }) {
  const binDir = path.join(root, 'bin');
  const status = { state: 'off', url: '', error: '' }; // off | starting | on | error
  let enabled = false;
  let child = null;
  let retry = 0;
  let retryTimer = null;

  const set = (patch) => {
    Object.assign(status, patch);
    onChange({ ...status });
  };

  async function ensureBinary() {
    const info = binaryInfo(binDir);
    if (fs.existsSync(info.file) || !info.url) return info.file;
    set({ state: 'starting', error: '', url: '' });
    console.log('  Cloudflare dasturi yuklab olinmoqda (bir marta, ~40 MB)…');
    fs.mkdirSync(binDir, { recursive: true });
    const r = await fetch(info.url);
    if (!r.ok) throw new Error(`Cloudflare dasturini yuklab bo‘lmadi (HTTP ${r.status})`);
    const tmp = info.file + '.download';
    fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
    fs.renameSync(tmp, info.file);
    if (process.platform !== 'win32') fs.chmodSync(info.file, 0o755);
    return info.file;
  }

  async function run() {
    if (!enabled || child) return;
    clearTimeout(retryTimer);
    let bin;
    try {
      bin = await ensureBinary();
    } catch (e) {
      set({ state: 'error', url: '', error: 'Internet yo‘q yoki yuklab bo‘lmadi: ' + e.message });
      return scheduleRetry();
    }
    if (!enabled) return;
    set({ state: 'starting', url: '', error: '' });
    child = spawn(bin, ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'], { windowsHide: true });
    const onData = (buf) => {
      const m = String(buf).match(URL_RE);
      if (m && status.url !== m[0]) {
        retry = 0;
        set({ state: 'on', url: m[0], error: '' });
        console.log(`  Internet orqali mehmonlar sahifasi: ${m[0]}/guest`);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (e) => {
      set({ state: 'error', url: '', error: 'Cloudflare dasturini ishga tushirib bo‘lmadi: ' + e.message });
    });
    child.on('exit', () => {
      child = null;
      if (!enabled) return set({ state: 'off', url: '', error: '' });
      set({ state: 'error', url: '', error: status.error || 'Internet bilan aloqa uzildi, qayta ulanmoqda…' });
      scheduleRetry();
    });
  }

  function scheduleRetry() {
    if (!enabled) return;
    retry = Math.min(retry + 1, 6);
    retryTimer = setTimeout(run, retry * 10000); // 10, 20, ... 60 soniya
  }

  // Sog'liqni tekshirish: Cloudflare vaqtinchalik manzili ba'zan "o'lib" qoladi (telefonda "сервер не найден").
  // Har daqiqada manzilni tekshiramiz; 3 marta ketma-ket javob bo'lmasa, tunnelni qayta ochib yangi manzil olamiz
  // (ekrandagi QR-kod o'zi yangilanadi).
  let fails = 0;
  setInterval(async () => {
    if (!enabled || status.state !== 'on' || !status.url || !child) { fails = 0; return; }
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 12000);
      const r = await fetch(status.url + '/icon-192.png', { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      fails = r.ok ? 0 : fails + 1;
    } catch (e) {
      fails++;
    }
    if (fails >= 3) {
      fails = 0;
      console.log('  Internet manzili javob bermayapti — yangi manzil olinmoqda…');
      status.error = 'Manzil yangilanmoqda…';
      child.kill();
    }
  }, Number(process.env.TUNNEL_CHECK_MS) || 60 * 1000);

  return {
    status,
    start() {
      enabled = true;
      run();
    },
    stop() {
      enabled = false;
      clearTimeout(retryTimer);
      if (child) child.kill();
      else set({ state: 'off', url: '', error: '' });
    },
  };
}

module.exports = { createTunnel, binaryInfo };
