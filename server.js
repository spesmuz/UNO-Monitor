// UNO Monitor — monitorni kompyuter (yoki shu Wi-Fi'dagi telefon) orqali boshqarish serveri.
// Hech qanday qo'shimcha paket kerak emas: faqat Node.js (18+).
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT) || 8080;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const STATE_FILE = path.join(ROOT, 'state.json');
const MAX_UPLOAD = 500 * 1024 * 1024; // 500 MB

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg',
};
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'];
const VIDEO_EXT = ['.mp4', '.webm', '.mov', '.mkv'];

const DEFAULT_STATE = {
  mode: 'text', // text | image | video | web | clock | slideshow | black
  text: 'UNO Monitor',
  textColor: '#ffffff',
  bgColor: '#000000',
  textSize: 10, // vw
  media: '', // /uploads/... fayl
  url: '',
  muted: true,
  slideshow: [], // fayllar ro'yxati
  interval: 8, // soniya
  fit: 'contain', // contain | cover
  rev: 0,
};

let state = loadState();

function loadState() {
  try {
    return { ...DEFAULT_STATE, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveState() {
  fs.writeFile(STATE_FILE, JSON.stringify(state, null, 2), () => {});
}

// ---- Server-Sent Events: monitor sahifasi shu orqali yangilanishlarni oladi ----
const clients = new Set();
const displays = new Set(); // faqat haqiqiy monitor ekranlari

function screenCount() { return displays.size; }

function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}

setInterval(() => {
  for (const res of clients) res.write(': ping\n\n');
}, 20000);

// ---- Yordamchi funksiyalar ----
function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('Fayl juda katta'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function safeName(name) {
  const ext = path.extname(name).toLowerCase();
  const base = path
    .basename(name, path.extname(name))
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .slice(0, 60) || 'fayl';
  return { base, ext };
}

function listMedia() {
  return fs
    .readdirSync(UPLOAD_DIR)
    .filter((f) => !f.startsWith('.'))
    .map((f) => {
      const ext = path.extname(f).toLowerCase();
      const type = IMAGE_EXT.includes(ext) ? 'image' : VIDEO_EXT.includes(ext) ? 'video' : 'other';
      const st = fs.statSync(path.join(UPLOAD_DIR, f));
      return { name: f, url: '/uploads/' + encodeURIComponent(f), type, size: st.size, time: st.mtimeMs };
    })
    .filter((m) => m.type !== 'other')
    .sort((a, b) => b.time - a.time);
}

function localAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    }
  }
  return out;
}

function serveFile(req, res, filePath) {
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { error: 'Topilmadi' });
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    // Video uchun Range so'rovlarini qo'llab-quvvatlash (oldinga/orqaga o'tkazish uchun)
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (start >= st.size || end >= st.size || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Range': `bytes ${start}-${end}/${st.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
      fs.createReadStream(filePath).pipe(res);
    }
  });
}

function insideDir(dir, file) {
  const rel = path.relative(dir, file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// ---- So'rovlarni qayta ishlash ----
const ALLOWED_KEYS = Object.keys(DEFAULT_STATE).filter((k) => k !== 'rev');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(url.pathname);

  try {
    if (p === '/') {
      res.writeHead(302, { Location: '/control' });
      return res.end();
    }
    if (p === '/control') return serveFile(req, res, path.join(PUBLIC_DIR, 'control.html'));
    if (p === '/display') return serveFile(req, res, path.join(PUBLIC_DIR, 'display.html'));

    if (p === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      res.write(`event: state\ndata: ${JSON.stringify(state)}\n\n`);
      clients.add(res);
      if (url.searchParams.get('role') === 'display') displays.add(res);
      res.write(`event: screens\ndata: ${JSON.stringify({ count: screenCount() })}\n\n`);
      broadcast('screens', { count: screenCount() });
      req.on('close', () => {
        clients.delete(res);
        displays.delete(res);
        broadcast('screens', { count: screenCount() });
      });
      return;
    }

    if (p === '/api/state' && req.method === 'GET') return send(res, 200, state);

    if (p === '/api/state' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req, 1024 * 1024)).toString('utf8') || '{}');
      for (const k of ALLOWED_KEYS) if (k in body) state[k] = body[k];
      state.rev = (state.rev || 0) + 1;
      saveState();
      broadcast('state', state);
      return send(res, 200, state);
    }

    if (p === '/api/reload' && req.method === 'POST') {
      broadcast('reload', {});
      return send(res, 200, { ok: true });
    }

    if (p === '/api/info') {
      return send(res, 200, { port: PORT, addresses: localAddresses(), screens: screenCount() });
    }

    if (p === '/api/media' && req.method === 'GET') return send(res, 200, listMedia());

    if (p === '/api/upload' && req.method === 'POST') {
      const { base, ext } = safeName(url.searchParams.get('name') || 'fayl');
      if (![...IMAGE_EXT, ...VIDEO_EXT].includes(ext)) {
        return send(res, 400, { error: 'Faqat rasm yoki video fayl yuklash mumkin' });
      }
      let name = base + ext;
      for (let i = 1; fs.existsSync(path.join(UPLOAD_DIR, name)); i++) name = `${base}_${i}${ext}`;
      const data = await readBody(req, MAX_UPLOAD);
      fs.writeFileSync(path.join(UPLOAD_DIR, name), data);
      return send(res, 200, { name, url: '/uploads/' + encodeURIComponent(name) });
    }

    if (p.startsWith('/api/media/') && req.method === 'DELETE') {
      const file = path.join(UPLOAD_DIR, p.slice('/api/media/'.length));
      if (!insideDir(UPLOAD_DIR, file)) return send(res, 400, { error: 'Noto‘g‘ri fayl' });
      fs.rmSync(file, { force: true });
      return send(res, 200, { ok: true });
    }

    if (p.startsWith('/uploads/')) {
      const file = path.join(UPLOAD_DIR, p.slice('/uploads/'.length));
      if (!insideDir(UPLOAD_DIR, file)) return send(res, 400, { error: 'Noto‘g‘ri fayl' });
      return serveFile(req, res, file);
    }

    const file = path.join(PUBLIC_DIR, p);
    if (insideDir(PUBLIC_DIR, file)) return serveFile(req, res, file);
    send(res, 404, { error: 'Topilmadi' });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  UNO Monitor ishga tushdi\n');
  console.log(`  Boshqaruv paneli:  http://localhost:${PORT}/control`);
  console.log(`  Monitor ekrani:    http://localhost:${PORT}/display`);
  for (const ip of localAddresses()) {
    console.log(`  Telefondan (Wi-Fi): http://${ip}:${PORT}/control`);
  }
  console.log('\n  To‘xtatish uchun: Ctrl + C\n');
});
