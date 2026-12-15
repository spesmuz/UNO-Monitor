// UNO Monitor — pultga istalgan joydan kirish uchun Cloudflare'ning doimiy tunneli (o'z domeningiz bilan).
// Bepul va trafik chegarasi yo'q. Cloudflare saytida (Zero Trust → Networks → Tunnels) tunnel ochiladi,
// uning tokeni va manzili (masalan pult.sizningdomen.uz) shu yerga kiritiladi.
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { binaryInfo } = require('./tunnel');

// Cloudflare ko'rsatadigan butun buyruqni ("cloudflared.exe service install eyJ…") nusxalasa ham tokenni ajratib olamiz
function extractToken(s) {
  const m = String(s || '').match(/eyJ[A-Za-z0-9_\-+/=]{40,}/);
  return m ? m[0] : '';
}

function createCfTunnel({ root, onChange }) {
  const binDir = path.join(root, 'bin');
  const status = { state: 'off', url: '', error: '' }; // off | starting | on | error
  let opts = null, child = null, retry = 0, retryTimer = null, checkErr = '';

  const set = (patch) => { Object.assign(status, patch); onChange({ ...status }); };
  process.on('exit', () => { try { if (child) child.kill(); } catch (e) {} });

  async function ensureBinary() {
    const info = binaryInfo(binDir);
    if (fs.existsSync(info.file) || !info.url) return info.file;
    set({ state: 'starting', url: '', error: '' });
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
    if (!opts || child) return;
    clearTimeout(retryTimer);
    let bin;
    try { bin = await ensureBinary(); } catch (e) {
      set({ state: 'error', url: '', error: 'Internet yo‘q yoki yuklab bo‘lmadi: ' + e.message });
      return scheduleRetry();
    }
    if (!opts) return;
    set({ state: 'starting', url: '', error: '' });
    const c = spawn(bin, ['tunnel', '--no-autoupdate', 'run'], { windowsHide: true, env: { ...process.env, TUNNEL_TOKEN: opts.token } });
    child = c;
    const onData = (buf) => {
      const t = String(buf);
      if (/Registered tunnel connection/i.test(t)) {
        retry = 0;
        if (status.state !== 'on' && !checkErr) {
          set({ state: 'on', url: 'https://' + opts.domain, error: '' });
          console.log(`  Pult internet orqali (Cloudflare): https://${opts.domain}/control`);
          setTimeout(selfCheck, 15000);
        }
      } else if (/Unauthorized|invalid tunnel secret|token.*(invalid|malformed)|Provided Tunnel token is not valid/i.test(t)) {
        set({ state: 'error', url: '', error: 'Cloudflare tokeni noto‘g‘ri. Tunnel sahifasidan tokenni qayta nusxalang' });
      }
    };
    c.stdout.on('data', onData);
    c.stderr.on('data', onData);
    c.on('error', (e) => set({ state: 'error', url: '', error: 'Cloudflare dasturini ishga tushirib bo‘lmadi: ' + e.message }));
    c.on('exit', () => {
      if (child !== c) return;
      child = null;
      if (!opts) return set({ state: 'off', url: '', error: '' });
      set({ state: 'error', url: '', error: status.error || 'Aloqa uzildi, qayta ulanmoqda…' });
      scheduleRetry();
    });
  }

  // Tunnel ulangan bo'lsa ham, domen Cloudflare'da hali sozlanmagan bo'lishi mumkin — o'zimizni internet orqali tekshiramiz
  async function selfCheck() {
    if (!opts || !child) return;
    let msg = '';
    try {
      const r = await fetch(`https://${opts.domain}/api/auth/status`, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
      const j = await r.json().catch(() => null);
      if (!j || !('hasPassword' in j)) msg = `Manzil ${opts.domain} shu kompyuterga yo‘naltirilmagan (Cloudflare → Tunnel → Public Hostname: http://localhost:8080 ni tekshiring, HTTP ${r.status})`;
    } catch (e) {
      msg = `Manzil ${opts.domain} hali ochilmayapti (domen Cloudflare'ga ulanishi bir necha soat olishi mumkin)`;
    }
    if (msg) { checkErr = msg; set({ state: 'error', url: '', error: msg }); }
    else if (checkErr || status.state !== 'on') { checkErr = ''; set({ state: 'on', url: 'https://' + opts.domain, error: '' }); }
  }
  setInterval(selfCheck, 5 * 60 * 1000).unref();

  function scheduleRetry() {
    if (!opts) return;
    retry = Math.min(retry + 1, 6);
    retryTimer = setTimeout(run, retry * 10000);
  }

  return {
    status,
    start(token, domain) {
      if (child) { const c = child; child = null; c.kill(); }
      opts = { token, domain }; retry = 0; checkErr = '';
      run();
    },
    stop() {
      opts = null; checkErr = '';
      clearTimeout(retryTimer);
      if (child) { const c = child; child = null; c.kill(); }
      set({ state: 'off', url: '', error: '' });
    },
    check: selfCheck,
  };
}

module.exports = { createCfTunnel, extractToken };
