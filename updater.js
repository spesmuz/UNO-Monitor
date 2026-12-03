// UNO Monitor — telefondan bir tugma bilan yangilash: GitHub'dan eng yangi versiyani yuklab, o'rnatadi.
// Foydalanuvchi ma'lumotlari (parol, sozlamalar, suratlar) tegilmaydi.
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Yangilanish paytida tegilmaydigan narsalar
const API = process.env.UPDATE_API || 'https://api.github.com'; // sinov uchun almashtirish mumkin
const CODELOAD = process.env.UPDATE_CODELOAD || 'https://codeload.github.com';
const WEB = process.env.UPDATE_WEB || 'https://github.com';
const KEEP = new Set(['config.json', 'state.json', 'data', 'uploads', 'bin', '.uno-version', 'update_tmp', 'start.bat', 'autostart.bat', '.git']);

// Zip arxivni ochish (tashqi dasturlarsiz, Windows/Linux/Mac'da bir xil ishlaydi)
function unzip(buf, dest) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Zip arxiv buzilgan');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const base = path.resolve(dest);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('Zip arxiv buzilgan');
    const method = buf.readUInt16LE(off + 10);
    const csize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28), extraLen = buf.readUInt16LE(off + 30), commLen = buf.readUInt16LE(off + 32);
    const local = buf.readUInt32LE(off + 42);
    const name = buf.slice(off + 46, off + 46 + nameLen).toString('utf8');
    off += 46 + nameLen + extraLen + commLen;
    const target = path.resolve(base, name);
    if (!target.startsWith(base + path.sep)) continue; // arxivdan tashqariga yozishga yo'l qo'ymaymiz
    if (name.endsWith('/')) { fs.mkdirSync(target, { recursive: true }); continue; }
    const lNameLen = buf.readUInt16LE(local + 26), lExtraLen = buf.readUInt16LE(local + 28);
    const data = buf.slice(local + 30 + lNameLen + lExtraLen, local + 30 + lNameLen + lExtraLen + csize);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, method === 8 ? zlib.inflateRawSync(data) : data);
  }
}

function createUpdater({ root, getConfig, saveConfig }) {
  const repo = () => getConfig().updateRepo || 'spesmuz/UNO-Monitor';
  const branch = () => getConfig().updateBranch || 'main';
  const versionFile = path.join(root, '.uno-version');
  const status = { state: 'idle', error: '', remote: null }; // idle | checking | downloading | installing | done | error

  const headers = () => {
    const h = { 'User-Agent': 'uno-monitor-updater', Accept: 'application/vnd.github+json' };
    const t = getConfig().githubToken;
    if (t) h.Authorization = `Bearer ${t}`;
    return h;
  };
  const localVersion = () => {
    try { return JSON.parse(fs.readFileSync(versionFile, 'utf8')); } catch { return { sha: '', date: '' }; }
  };

  async function fromAtom(apiStatus) {
    const r = await fetch(`${WEB}/${repo()}/commits/${branch()}.atom`, { headers: { 'User-Agent': 'uno-monitor-updater' } });
    if (!r.ok) throw new Error(`GitHub javob bermadi (HTTP ${apiStatus}/${r.status})`);
    const t = await r.text();
    const entry = (t.match(/<entry>([\s\S]*?)<\/entry>/) || [])[1] || '';
    const sha = (entry.match(/Commit\/([0-9a-f]{40})/) || [])[1];
    if (!sha) throw new Error('GitHub javobini o‘qib bo‘lmadi');
    const dec = (x) => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    return {
      sha,
      date: (entry.match(/<updated>([^<]+)<\/updated>/) || [])[1] || '',
      message: dec(((entry.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').trim()),
    };
  }

  async function check() {
    status.state = 'checking'; status.error = '';
    try {
      const r = await fetch(`${API}/repos/${repo()}/commits/${branch()}`, { headers: headers() });
      if (r.status === 404 || r.status === 401) {
        throw new Error(getConfig().githubToken ? 'GitHub tokeni noto‘g‘ri yoki repoga ruxsati yo‘q' : 'Repo yopiq (private). GitHub tokenini kiriting yoki repoga ochiq ruxsat bering');
      }
      if (r.ok) {
        const j = await r.json();
        status.remote = { sha: j.sha, date: j.commit?.committer?.date || '', message: (j.commit?.message || '').split('\n')[0] };
      } else {
        // API cheklagan bo'lsa (soatiga 60 so'rov) — cheklovsiz commit lentasidan o'qiymiz
        status.remote = await fromAtom(r.status);
      }
      const j = { sha: status.remote.sha };
      status.state = 'idle';
      const local = localVersion();
      return { local, remote: status.remote, available: !local.sha || local.sha !== j.sha };
    } catch (e) {
      status.state = 'error'; status.error = e.message;
      throw e;
    }
  }

  function copyTree(src, dst) {
    for (const name of fs.readdirSync(src)) {
      if (KEEP.has(name) && fs.existsSync(path.join(dst, name))) continue; // ishlab turgan .bat va foydalanuvchi ma'lumotlari tegilmaydi
      const s = path.join(src, name), d = path.join(dst, name);
      const st = fs.statSync(s);
      if (st.isDirectory()) {
        fs.mkdirSync(d, { recursive: true });
        copyTree(s, d);
      } else {
        fs.copyFileSync(s, d);
      }
    }
  }

  async function apply() {
    const info = await check();
    const tmp = path.join(root, 'update_tmp');
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    try {
      status.state = 'downloading';
      const url = getConfig().githubToken
        ? `${API}/repos/${repo()}/zipball/${branch()}`
        : `${CODELOAD}/${repo()}/zip/refs/heads/${branch()}`;
      const r = await fetch(url, { headers: headers(), redirect: 'follow' });
      if (!r.ok) throw new Error(`Yuklab bo‘lmadi (HTTP ${r.status})`);
      const buf = Buffer.from(await r.arrayBuffer());

      status.state = 'installing';
      unzip(buf, tmp);
      const top = fs.readdirSync(tmp).map((n) => path.join(tmp, n)).find((p) => fs.statSync(p).isDirectory());
      if (!top || !fs.existsSync(path.join(top, 'server.js')) || !fs.existsSync(path.join(top, 'public'))) {
        throw new Error('Yuklangan arxiv noto‘g‘ri');
      }
      copyTree(top, root);
      fs.writeFileSync(versionFile, JSON.stringify(info.remote, null, 2));
      status.state = 'done';
      return info.remote;
    } catch (e) {
      status.state = 'error'; status.error = e.message;
      throw e;
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  function setToken(token) {
    const cfg = getConfig();
    if (token) cfg.githubToken = String(token).trim(); else delete cfg.githubToken;
    saveConfig();
  }

  return { status, check, apply, setToken, localVersion };
}

module.exports = { createUpdater };
