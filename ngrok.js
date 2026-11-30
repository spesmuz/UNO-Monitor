// UNO Monitor — pultga istalgan joydan (mobil internet orqali ham) kirish uchun ngrok tunneli.
// ngrok bepul tarifda bitta doimiy manzil beradi (masalan uno-pult.ngrok-free.app), domen kerak emas.
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const BASE = 'https://bin.equinox.io/c/bNyj1mQVY4c/';

function binaryInfo(binDir) {
  if (process.env.NGROK_BIN) return { file: process.env.NGROK_BIN };
  const a = process.arch === 'arm64' ? 'arm64' : process.arch === 'ia32' ? '386' : 'amd64';
  if (process.platform === 'win32') return { file: path.join(binDir, 'ngrok.exe'), url: BASE + `ngrok-v3-stable-windows-${a}.zip` };
  if (process.platform === 'darwin') return { file: path.join(binDir, 'ngrok'), url: BASE + `ngrok-v3-stable-darwin-${a}.zip` };
  return { file: path.join(binDir, 'ngrok'), url: BASE + `ngrok-v3-stable-linux-${a}.tgz` };
}

function createNgrok({ root, port, onChange }) {
  const binDir = path.join(root, 'bin');
  const status = { state: 'off', url: '', error: '' }; // off | starting | on | error
  let opts = null;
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
    set({ state: 'starting', url: '', error: '' });
    console.log('  ngrok dasturi yuklab olinmoqda (bir marta)…');
    fs.mkdirSync(binDir, { recursive: true });
    const r = await fetch(info.url);
    if (!r.ok) throw new Error(`ngrok dasturini yuklab bo‘lmadi (HTTP ${r.status})`);
    const archive = path.join(binDir, path.basename(info.url));
    fs.writeFileSync(archive, Buffer.from(await r.arrayBuffer()));
    // Windows 10+ va Linux'da "tar" zip va tgz arxivlarni ochadi
    const x = spawnSync('tar', ['-xf', archive, '-C', binDir], { windowsHide: true });
    fs.rmSync(archive, { force: true });
    if (x.status !== 0 || !fs.existsSync(info.file)) throw new Error('ngrok arxivini ochib bo‘lmadi');
    if (process.platform !== 'win32') fs.chmodSync(info.file, 0o755);
    return info.file;
  }

  function handleLine(line) {
    let j;
    try { j = JSON.parse(line); } catch { return; }
    if (j.msg === 'started tunnel' && j.url) {
      retry = 0;
      set({ state: 'on', url: j.url.replace(/\/$/, ''), error: '' });
      console.log(`  Pult internet orqali: ${j.url}/control`);
    } else if ((j.lvl === 'eror' || j.lvl === 'crit') && j.err) {
      let err = String(j.err);
      if (/authtoken|ERR_NGROK_10[57]|ERR_NGROK_4018/i.test(err)) err = 'ngrok tokeni noto‘g‘ri';
      else if (/ERR_NGROK_3200|not found|reserved|domain/i.test(err) && !/session/i.test(err)) err = 'Manzil (domen) noto‘g‘ri yoki sizning ngrok hisobingizga tegishli emas';
      else if (/ERR_NGROK_108|simultaneous|session/i.test(err)) err = 'Bu ngrok hisobi boshqa kompyuterda ham ishlayapti';
      set({ state: 'error', url: '', error: err.split('\n')[0].slice(0, 200) });
    }
  }

  async function run() {
    if (!opts || child) return;
    clearTimeout(retryTimer);
    let bin;
    try {
      bin = await ensureBinary();
    } catch (e) {
      set({ state: 'error', url: '', error: 'Internet yo‘q yoki yuklab bo‘lmadi: ' + e.message });
      return scheduleRetry();
    }
    if (!opts) return;
    set({ state: 'starting', url: '', error: '' });
    const c = spawn(bin, ['http', String(port), '--url', 'https://' + opts.domain, '--log', 'stdout', '--log-format', 'json'], {
      windowsHide: true,
      env: { ...process.env, NGROK_AUTHTOKEN: opts.token },
    });
    child = c;
    let buf = '';
    const onData = (d) => {
      buf += d;
      const lines = buf.split('\n');
      buf = lines.pop();
      lines.forEach(handleLine);
    };
    c.stdout.on('data', onData);
    c.stderr.on('data', onData);
    c.on('error', (e) => set({ state: 'error', url: '', error: 'ngrok dasturini ishga tushirib bo‘lmadi: ' + e.message }));
    c.on('exit', () => {
      if (child !== c) return; // eski (almashtirilgan) jarayon
      child = null;
      if (!opts) return set({ state: 'off', url: '', error: '' });
      set({ state: 'error', url: '', error: status.error || 'Aloqa uzildi, qayta ulanmoqda…' });
      scheduleRetry();
    });
  }

  function scheduleRetry() {
    if (!opts) return;
    retry = Math.min(retry + 1, 6);
    retryTimer = setTimeout(run, retry * 10000);
  }

  return {
    status,
    start(token, domain) {
      if (child) child.kill();
      child = null;
      opts = { token, domain };
      retry = 0;
      run();
    },
    stop() {
      opts = null;
      clearTimeout(retryTimer);
      if (child) child.kill();
      else set({ state: 'off', url: '', error: '' });
    },
  };
}

module.exports = { createNgrok };
