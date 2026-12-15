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
  let needFresh = false;
  // Dastur yopilganda (yangilanish, qayta ishga tushish) ngrok ham yopilsin — aks holda Windows'da
  // eski ngrok orqa fonda qolib, yangisini "bu manzil allaqachon band" deb ulamaydi
  process.on('exit', () => { try { if (child) child.kill(); } catch (e) {} });
  let firstRun = true;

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
      lastUrl = j.url.replace(/\/$/, '');
      set({ state: 'on', url: lastUrl, error: '' });
      setTimeout(selfCheck, 20000);
      console.log(`  Pult internet orqali: ${j.url}/control`);
    } else if ((j.lvl === 'eror' || j.lvl === 'crit') && j.err) {
      let err = String(j.err);
      // ngrok eski versiyani qabul qilmay qo'ysa — dasturni o'chirib, yangisini yuklab olamiz
      if (/ERR_NGROK_12[01]|too old|update your agent|minimum supported/i.test(err)) { needFresh = true; err = 'ngrok dasturi eskirgan — yangisi yuklab olinmoqda…'; }
      else if (/ERR_NGROK_334|already online/i.test(err)) { firstRun = true; err = 'Eski ngrok jarayoni manzilni band qilgan — yopilib, qayta ulanmoqda…'; }
      else if (/authtoken|ERR_NGROK_10[57]|ERR_NGROK_4018/i.test(err)) err = 'ngrok tokeni noto‘g‘ri';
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
      if (needFresh) { needFresh = false; try { fs.rmSync(binaryInfo(binDir).file, { force: true }); } catch (e) {} }
      if (firstRun) {
        firstRun = false;
        // oldingi ishga tushirishdan qolib ketgan ngrok jarayonini yopamiz
        if (process.platform === 'win32') spawnSync('taskkill', ['/f', '/im', 'ngrok.exe'], { windowsHide: true });
        else spawnSync('pkill', ['-f', path.join(binDir, 'ngrok')], {});
      }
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

  // ngrok "ulandi" desa ham, hisob chegarasi tugagan bo'lishi mumkin (ERR_NGROK_725 va h.k.) —
  // har 5 daqiqada o'z manzilimizni internet orqali tekshiramiz
  let checkErr = '';
  async function selfCheck() {
    const url = status.state === 'on' || checkErr ? (lastUrl || status.url) : '';
    if (!url || !opts) return;
    try {
      const r = await fetch(url + '/api/auth/status', { headers: { 'ngrok-skip-browser-warning': '1' }, signal: AbortSignal.timeout(15000) });
      const code = r.headers.get('ngrok-error-code') || '';
      if (code) {
        checkErr = /725/.test(code) ? 'ngrok bepul tarifining oylik trafik chegarasi tugagan (' + code + '). Telefon pulti chegara yangilanguncha faqat Wi‑Fi orqali ishlaydi'
          : /734|735|720|702/.test(code) ? 'ngrok bepul tarifining oylik chegarasi tugagan (' + code + ')'
          : 'ngrok xatosi: ' + code;
        set({ state: 'error', url: '', error: checkErr });
      } else if (checkErr) {
        checkErr = '';
        set({ state: 'on', url: lastUrl, error: '' });
      }
    } catch (e) {}
  }
  let lastUrl = '';
  setInterval(selfCheck, 5 * 60 * 1000).unref();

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
