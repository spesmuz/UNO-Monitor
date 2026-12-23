// UNO Monitor — zaldagi ekranni iPhone/kompyuter orqali boshqarish serveri.
// Qo'shimcha paket kerak emas: faqat Node.js (18+).
'use strict';

const http = require('http');
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { createTunnel } = require('./tunnel');
const { createNgrok } = require('./ngrok');
const { createCfTunnel, extractToken } = require('./cftunnel');
const { createTurn, parseTurn } = require('./turn');
const { createUpdater } = require('./updater');
const { createQuiz } = require('./quiz');
const { createRace } = require('./race');
const { launchWindows } = require('./launcher');

const VERSION = '2026.12.23-16'; // har bir o'zgarishda oshiriladi
const PORT = Number(process.env.PORT) || 8080;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const PARTS_DIR = path.join(UPLOAD_DIR, '.parts'); // bo'laklab yuklash uchun vaqtinchalik joy
try { fs.rmSync(PARTS_DIR, { recursive: true, force: true }); } catch {} // yarim qolgan eski yuklashlar
const GUEST_DIR = path.join(UPLOAD_DIR, 'guests');
const DATA_DIR = path.join(ROOT, 'data');
const STATE_FILE = path.join(ROOT, 'state.json');
const CONFIG_FILE = path.join(ROOT, 'config.json'); // parol (shifrlangan), qurilmalar, sozlamalar
const PHOTOS_FILE = path.join(DATA_DIR, 'photos.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const TEMPLATES_FILE = path.join(DATA_DIR, 'templates.json');
const MAX_UPLOAD = 500 * 1024 * 1024; // 500 MB (admin)
const MAX_GUEST_UPLOAD = 95 * 1024 * 1024; // mehmon yuklashi uchun (Cloudflare 100 MB gacha o'tkazadi)
const GUEST_COOKIE = 'uno_guest';
const COOKIE = 'uno_session';
const SESSION_DAYS = 365; // telefon ilovasi bir yil davomida qayta parol so'ramaydi
const MIN_PASSWORD = 4;

for (const d of [UPLOAD_DIR, GUEST_DIR, DATA_DIR]) fs.mkdirSync(d, { recursive: true });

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
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'];
const VIDEO_EXT = ['.mp4', '.webm', '.mov', '.mkv'];
const AUDIO_EXT = ['.mp3', '.m4a', '.aac', '.wav', '.ogg'];

// ---- JSON fayllar bilan ishlash ----
function readJsonFile(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function writeJsonFile(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

// ---- Ekran holati ----
const DEFAULT_STATE = {
  scene: 'logo', // logo | qr | photos | text | birthday | video | black | live | quiz
  quizPrev: '', // viktorinadan oldingi sahna
  racePrev: '', // ovoz poygasidan oldingi sahna
  lang: 'uz', // uz | ru
  aspect: 1, // ekran proporsiyasini to'g'rilash (gorizontal cho'zish)
  brand: { name: 'UNO', subtitle: 'AIRWAYS RESTAURANT', logo: '' },
  logo: { welcome: '', bg: { type: 'black', src: '' }, dim: 0, pulse: 0, size: 100, corner: 160 }, // size: logotip o'lchami, %; corner: suratlar sahifasidagi burchak logotipi, %
  text: {
    text: '', font: 'Cormorant Garamond', color: '#f5c96a', gradient: false, color2: '#ffffff',
    bg: { type: 'black', src: '' }, dim: 70, pulse: 3,
  },
  video: { src: '' },
  photos: { layout: 'full', interval: 8, effect: 'carousel', frame: '4:5' }, // layout: frame | full | blur; effect: carousel | cube | flip | fade
  birthday: {
    template: 'confetti', photos: [], title: 'Tug‘ilgan kuningiz muborak!', name: '', message: '',
    social: 'none', nick: '', music: '', // music: tabrik videosi uchun qo'shiq (ixtiyoriy)
  },
  dance: { on: false, bpm: 110, anchor: 0, intensity: 6, targets: ['logo', 'text', 'flash', 'fade'] },
  guest: { wifiName: '', wifiPass: '', host: '' }, // mehmonlar sahifasi: Wi-Fi va manzil
  live: { prevScene: '', audio: false, fit: 'contain', rotate: 0 }, // rotate: videoni burish (0/90/180/270), iPhone burilish qulfi yoqilganda kerak // jonli efir (scene: 'live'); fit: contain = to'liq sig'dirish, cover = ekranni to'ldirish
  rev: 0,
};

function mergeState(base, saved) {
  const out = { ...base };
  for (const k of Object.keys(saved || {})) {
    if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && saved[k] && typeof saved[k] === 'object') {
      out[k] = mergeState(base[k], saved[k]);
    } else if (k in base && typeof saved[k] === typeof base[k] && Array.isArray(saved[k]) === Array.isArray(base[k])) {
      out[k] = saved[k]; // eski versiyadagi mos kelmaydigan maydonlar e'tiborsiz qoldiriladi
    }
  }
  return out;
}

let state = mergeState(DEFAULT_STATE, readJsonFile(STATE_FILE, {}));
const saveState = () => writeJsonFile(STATE_FILE, state);
// Dastur qayta ishga tushganda poyga/viktorina xotirada yo'q — ekran oldingi sahnaga qaytadi
if (state.scene === 'race') state.scene = state.racePrev && state.racePrev !== 'race' ? state.racePrev : 'logo';
if (state.scene === 'quiz') state.scene = state.quizPrev && state.quizPrev !== 'quiz' ? state.quizPrev : 'logo';

// ---- Mehmonlar suratlari, foydalanuvchilar, shablonlar ----
let photos = readJsonFile(PHOTOS_FILE, []); // {id,url,type,from,caption,status,layout,time}
const users = readJsonFile(USERS_FILE, {}); // mehmonId -> {id,name,first,last,count,uploads}
const templates = readJsonFile(TEMPLATES_FILE, { text: [], birthday: [] });
const savePhotos = () => writeJsonFile(PHOTOS_FILE, photos);
const saveUsers = () => writeJsonFile(USERS_FILE, users);
const saveTemplates = () => writeJsonFile(TEMPLATES_FILE, templates);

const newId = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

function shownPhotos() {
  return photos
    .filter((p) => p.status === 'shown')
    .map(({ id, url, type, from, caption, layout, time }) => ({ id, url, type, from: from?.name || '', caption, layout, time }));
}

function addPhoto({ url, type, from, caption, status }) {
  const p = { id: newId(), url, type, from: from || { name: 'Admin' }, caption: caption || '', status, layout: 'default', time: Date.now() };
  photos.unshift(p);
  savePhotos();
  photosChanged();
  return p;
}

function photosChanged() {
  broadcast('photos', shownPhotos());
  broadcast('admin', { pending: photos.filter((p) => p.status === 'pending').length });
}

// ---- Parol va kirish (admin panel himoyasi) ----
const config = { sessions: {}, moderation: true, publicUpload: true, autoUpdate: true, ...readJsonFile(CONFIG_FILE, {}) };
if (!config.liveKey) config.liveKey = crypto.randomBytes(16).toString('hex'); // kamera sahifasi uchun maxfiy kalit
const saveConfig = () => writeJsonFile(CONFIG_FILE, config);
saveConfig();

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}
function setPassword(password) {
  config.salt = crypto.randomBytes(16).toString('hex');
  config.passwordHash = hashPassword(password, config.salt);
}
function checkPassword(password) {
  if (!config.passwordHash) return false;
  const a = Buffer.from(hashPassword(password, config.salt), 'hex');
  const b = Buffer.from(config.passwordHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function deviceName(req) {
  const ua = req.headers['user-agent'] || '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows kompyuter';
  if (/Mac OS/i.test(ua)) return 'Mac';
  return 'Qurilma';
}

function createSession(req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  config.sessions[sha(token)] = { device: deviceName(req), created: now, lastSeen: now };
  saveConfig();
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`);
}

function currentSessionId(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const id = sha(token);
  const s = config.sessions[id];
  if (!s) return null;
  if (Date.now() - s.lastSeen > SESSION_DAYS * 86400 * 1000) {
    delete config.sessions[id];
    saveConfig();
    return null;
  }
  if (Date.now() - s.lastSeen > 3600 * 1000) {
    s.lastSeen = Date.now();
    saveConfig();
  }
  return id;
}

function clearCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

const hostOf = (req) => (req.headers.host || '').split(':')[0].toLowerCase();
// Pultning doimiy internet manzili (ngrok) orqali kelgan so'rov
const viaRemotePanel = (req) => { const h = hostOf(req); return (!!config.ngrokDomain && h === config.ngrokDomain) || (!!config.cfDomain && h === config.cfDomain); };

// Tunnel orqali internetdan kelgan so'rov (tunnellar ham 127.0.0.1 dan ulanadi!)
function fromInternet(req) {
  // X-Forwarded-For ishlatilmaydi: ba'zi antivirus/VPN/brauzerlar uni kompyuterning o'zidagi so'rovlarga ham qo'shadi
  return !!(req.headers['cf-connecting-ip'] || req.headers['cf-ray'] ||
    /\.trycloudflare\.com$/i.test(hostOf(req)) || viaRemotePanel(req));
}

function isLocal(req) {
  if (fromInternet(req)) return false;
  const a = req.socket.remoteAddress || '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

const clientIp = (req) => (fromInternet(req) && (req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim())) ||
  req.socket.remoteAddress || '';

// Parolni taxmin qilishdan himoya: 5 ta noto'g'ri urinishdan keyin 1 daqiqa kutish
const attempts = new Map();
function loginBlocked(ip) {
  const a = attempts.get(ip);
  return a && a.until > Date.now() ? Math.ceil((a.until - Date.now()) / 1000) : 0;
}
function loginFailed(ip) {
  const a = attempts.get(ip) || { count: 0, until: 0 };
  a.count++;
  if (a.count >= 5) {
    a.until = Date.now() + 60 * 1000;
    a.count = 0;
  }
  attempts.set(ip, a);
}

if (process.argv.includes('--reset-password')) {
  delete config.passwordHash;
  delete config.salt;
  config.sessions = {};
  saveConfig();
  console.log('\n  Parol o‘chirildi. Serverni ishga tushirib, kompyuterning o‘zida yangi parol o‘rnating.\n');
  process.exit(0);
}

// ---- Server-Sent Events ----
const clients = new Set();
const displays = new Set();
const screenCount = () => displays.size;

function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}

setInterval(() => broadcast('time', { now: Date.now() }), 10000);

// ---- Viktorina ----
const quizClients = new Map(); // mehmon telefoni (SSE) -> mehmon id
function quizChanged() {
  broadcast('quiz', quiz.displayState());
  for (const [res, gid] of quizClients) res.write(`event: quiz\ndata: ${JSON.stringify({ ...quiz.guestState(gid), now: Date.now() })}\n\n`);
}
const quiz = createQuiz({ file: path.join(DATA_DIR, 'quiz.json'), onChange: () => quizChanged() });
const race = createRace({
  onChange: () => broadcast('race', race.displayState()),
  // Poyga paytida sekundiga 10 marta — faqat zaldagi ekranlarga (pultga internet orqali ortiqcha trafik yubormaymiz)
  onTick: () => { const d = `event: race\ndata: ${JSON.stringify(race.displayState())}\n\n`; for (const r of displays) r.write(d); },
});
setInterval(() => { for (const res of quizClients.keys()) res.write(': ping\n\n'); }, 15000); // ngrok/Cloudflare jim ulanishni uzmasligi uchun tez-tez signal

// ---- Jonli efir: telefon kamerasi -> zaldagi ekran (WebRTC, server faqat signal uzatadi) ----
const liveCams = new Set();
function toCams(msg) {
  const data = `event: live\ndata: ${JSON.stringify(msg)}\n\n`;
  for (const res of liveCams) res.write(data);
}
setInterval(() => { for (const res of liveCams) res.write(': ping\n\n'); }, 15000);
// Kamera sahifasi yopilib qolsa (telefon qulflandi, ilova yopildi) ekran efirda qotib qolmasin:
// 20 soniya davomida birorta kamera ulanmagan bo'lsa, oldingi sahifaga qaytamiz
let liveOrphanTicks = 0;
setInterval(() => {
  if (state.scene !== 'live' || liveCams.size > 0) { liveOrphanTicks = 0; return; }
  if (++liveOrphanTicks < 4) return;
  liveOrphanTicks = 0;
  state.scene = state.live.prevScene && state.live.prevScene !== 'live' ? state.live.prevScene : 'logo';
  state.rev++;
  saveState();
  broadcast('live', { type: 'stop' });
  broadcast('state', statePayload());
}, 5000);

function liveKeyOk(url) {
  const k = url.searchParams.get('k') || '';
  return k.length === config.liveKey.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(config.liveKey));
}

// ---- Mehmonlar (QR orqali surat yuklash sahifasi) ----
function bestAddress() {
  const list = localAddresses();
  return list.find((a) => a.startsWith('192.168.')) || list.find((a) => a.startsWith('10.')) ||
    list.find((a) => /^172\.(1[6-9]|2\d|3[01])\./.test(a)) || list[0] || 'localhost';
}
const lanGuestUrl = () => `http://${(state.guest.host || '').trim() || bestAddress()}:${PORT}/guest`;
const publicActive = () => !!(config.publicUpload && tunnel.status.state === 'on' && tunnel.status.url);
const guestUrl = () => (publicActive() ? `${tunnel.status.url}/guest` : lanGuestUrl());
const appVersion = () => `${VERSION}:${(updater.localVersion().sha || '').slice(0, 7)}`;
const quizUrl = () => guestUrl().replace(/\/guest$/, '/quiz');
// Ovoz poygasi mikrofon ishlatadi — telefon faqat https sahifada mikrofonga ruxsat beradi
const raceUrl = () => (config.cfDomain && cftunnel.status.state === 'on' ? `https://${config.cfDomain}/race`
  : publicActive() ? `${tunnel.status.url}/race` : guestUrl().replace(/\/guest$/, '/race'));
const raceSecure = () => /^https:/.test(raceUrl());
const statePayload = () => ({ ...state, now: Date.now(), guestUrl: guestUrl(), quizUrl: quizUrl(), raceUrl: raceUrl(), publicActive: publicActive(), appVersion: appVersion() });
const updater = createUpdater({ root: ROOT, getConfig: () => config, saveConfig });

const ngrok = createNgrok({
  root: ROOT,
  port: PORT,
  onChange: (st) => broadcast('ngrok', st),
});
const cftunnel = createCfTunnel({ root: ROOT, onChange: (st) => broadcast('cf', st) });
const turn = createTurn({ getKey: () => (config.turnKeyId && config.turnToken ? { id: config.turnKeyId, token: config.turnToken } : null), onChange: (st) => broadcast('turn', st) });
// Cloudflare (o'z domeni) sozlangan bo'lsa — asosiy manzil shu, aks holda ngrok
const remotePanelUrl = () => (config.cfDomain ? `https://${config.cfDomain}/control` : config.ngrokDomain ? `https://${config.ngrokDomain}/control` : '');

const tunnel = createTunnel({
  root: ROOT,
  port: PORT,
  onChange: (st) => {
    broadcast('tunnel', st);
    broadcast('state', statePayload());
  },
});

function guestId(req, res) {
  let g = parseCookies(req)[GUEST_COOKIE];
  if (!/^[a-f0-9]{24}$/.test(g || '')) {
    g = crypto.randomBytes(12).toString('hex');
    res.setHeader('Set-Cookie', `${GUEST_COOKIE}=${g}; Path=/; SameSite=Lax; Max-Age=${365 * 86400}`);
  }
  return g;
}

function trackGuest(gid, { name, visit } = {}) {
  const now = Date.now();
  const u = users[gid] || { id: gid, first: now, count: 0, uploads: 0, name: '' };
  if (name) u.name = String(name).slice(0, 40);
  if (visit) u.count = (u.count || 0) + 1;
  u.last = now;
  users[gid] = u;
  saveUsers();
  return u;
}

// Bir mehmon 10 daqiqada ko'pi bilan 20 ta, bir IP manzil 60 ta fayl yuklay oladi
const guestUploads = new Map();
function rateOk(key, max) {
  const now = Date.now();
  const list = (guestUploads.get(key) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (list.length >= max) return false;
  list.push(now);
  guestUploads.set(key, list);
  return true;
}
const guestRateOk = (gid, ip) => rateOk('g:' + gid, 20) && rateOk('ip:' + ip, 60);

// Internetdan faqat shu manzillar ochiladi
const PUBLIC_PATHS = new Set(['/guest', '/api/guest/info', '/api/guest/mine', '/api/guest/upload', '/icon-192.png', '/apple-touch-icon.png', '/favicon.ico',
  '/live', '/api/live/events', '/api/live/begin', '/api/live/end', '/api/live/signal', '/api/live/fit', '/api/live/ice',
  '/quiz', '/api/quiz/events', '/api/quiz/state', '/api/quiz/join', '/api/quiz/answer',
  '/race', '/api/race/state', '/api/race/join', '/api/race/level', '/api/race/leave']); // jonli efir yo'llari kalit bilan tekshiriladi
const allowedFromInternet = (p, req) => viaRemotePanel(req) || PUBLIC_PATHS.has(p) || p.startsWith('/uploads/guests/') || /^\/race-jet-[0-9a-f]{6}\.webp$/.test(p) || (!!state.brand.logo && p === state.brand.logo); // logotip — poyga sahifasi uchun

// ---- ngrok'ni kompyuterning o'zida, brauzersiz sozlash (ngrok-sozlash.bat → ngrok.txt) ----
const NGROK_FILE = path.join(ROOT, 'ngrok.txt');
function applyNgrokFile() {
  if (!fs.existsSync(NGROK_FILE)) return;
  try {
    const [token, domainRaw] = fs.readFileSync(NGROK_FILE, 'utf8').split(/\r?\n/).map((x) => x.trim());
    fs.rmSync(NGROK_FILE, { force: true });
    const domain = String(domainRaw || '').toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!token || token.length < 20 || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
      console.log('\n  XATO: ngrok token yoki manzil noto‘g‘ri. ngrok-sozlash.bat ni qayta ishga tushiring.\n');
      return;
    }
    config.ngrokToken = token;
    config.ngrokDomain = domain;
    saveConfig();
    console.log(`\n  ngrok sozlandi: https://${domain}/control — ulanmoqda…\n`);
    ngrok.start(token, domain);
  } catch (e) {
    console.log('\n  XATO (ngrok.txt): ' + e.message + '\n');
  }
}

// ---- Avtomatik yangilanish (telefondan tugma bosmasdan) ----
const lastAuto = { time: 0, result: '' };
let autoBusy = false;
async function autoUpdateTick() {
  if (!config.autoUpdate || autoBusy) return;
  if (state.scene === 'live') return; // jonli efir paytida yangilamaymiz — keyingi tekshiruvda
  if (quiz.phase !== 'idle') return; // viktorina o'tayotganda ham
  if (race.phase !== 'idle') return; // ovoz poygasi paytida ham
  autoBusy = true;
  try {
    const r = await updater.check();
    lastAuto.time = Date.now();
    if (!r.available) { lastAuto.result = 'Eng so‘nggi versiya'; return; }
    const remote = await updater.apply();
    lastAuto.result = 'Yangilandi: ' + (remote.message || remote.sha);
    console.log('\n  Avtomatik yangilandi: ' + (remote.message || remote.sha) + '. Dastur qayta ishga tushmoqda…\n');
    setTimeout(() => process.exit(42), 500);
  } catch (e) {
    lastAuto.time = Date.now();
    lastAuto.result = 'Xato: ' + e.message;
  } finally {
    autoBusy = false;
  }
}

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
const readJson = async (req) => JSON.parse((await readBody(req, 2 * 1024 * 1024)).toString('utf8') || '{}');

function safeName(name) {
  const ext = path.extname(name).toLowerCase();
  const base = path.basename(name, path.extname(name)).replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 50) || 'fayl';
  return { base, ext };
}

async function saveUpload(req, url, dir, prefix, limit = MAX_UPLOAD) {
  const { base, ext } = safeName(url.searchParams.get('name') || 'fayl');
  const allowAudio = url.searchParams.get('audio') === '1' && dir === UPLOAD_DIR; // musiqa faqat admin yuklaydi
  if (![...IMAGE_EXT, ...VIDEO_EXT, ...(allowAudio ? AUDIO_EXT : [])].includes(ext)) throw Object.assign(new Error('Faqat rasm yoki video fayl yuklash mumkin'), { code: 400 });
  const name = `${base}_${newId()}${ext}`;
  const data = await readBody(req, limit);
  if (!data.length) throw Object.assign(new Error('Fayl bo‘sh'), { code: 400 });
  fs.writeFileSync(path.join(dir, name), data);
  return { url: prefix + encodeURIComponent(name), type: VIDEO_EXT.includes(ext) ? 'video' : 'image' };
}

function localAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

function serveFile(req, res, filePath) {
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      const rel = path.relative(ROOT, filePath);
      if (filePath.startsWith(PUBLIC_DIR) && /\.html$/.test(filePath)) {
        console.log(`  XATO: ${rel} fayli topilmadi. ZIP'ni papkaga to'liq qayta chiqaring.`);
        return send(res, 404, `<meta charset="utf-8"><body style="font:18px system-ui;padding:30px;background:#111;color:#eee">` +
          `<h2>${rel} fayli topilmadi</h2><p>Dastur fayllari to‘liq emas. UNO-Monitor.zip ni papka ustiga qayta chiqaring ("Заменить" → "Да") va start.bat ni qayta ishga tushiring.</p>`, 'text/html; charset=utf-8');
      }
      return send(res, 404, { error: 'Topilmadi' });
    }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    const cache = filePath.startsWith(UPLOAD_DIR) ? 'public, max-age=86400' : 'no-cache';
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const start = m && m[1] ? parseInt(m[1], 10) : 0;
      const end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (start >= st.size || end >= st.size || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, {
        'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`,
        'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': cache,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else if (/^(text\/|application\/(javascript|json|manifest)|image\/svg)/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && st.size > 1024) {
      // Matnli fayllarni siqib yuboramiz — mobil internetda pult 3–4 barobar tez ochiladi
      const key = filePath + ':' + st.mtimeMs;
      let gz = gzCache.get(key);
      if (!gz) {
        try { gz = zlib.gzipSync(fs.readFileSync(filePath), { level: 9 }); } catch { return send(res, 500, { error: 'O‘qib bo‘lmadi' }); }
        gzCache.set(key, gz);
        if (gzCache.size > 200) gzCache.delete(gzCache.keys().next().value);
      }
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': gz.length, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Cache-Control': cache });
      res.end(gz);
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': cache });
      fs.createReadStream(filePath).pipe(res);
    }
  });
}
const gzCache = new Map();

function insideDir(dir, file) {
  const rel = path.relative(dir, file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function redirect(res, to) {
  res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' });
  res.end();
}

function applyStatePatch(patch) {
  for (const k of Object.keys(patch)) {
    if (!(k in DEFAULT_STATE) || k === 'rev') continue;
    const v = patch[k];
    if (DEFAULT_STATE[k] && typeof DEFAULT_STATE[k] === 'object' && !Array.isArray(DEFAULT_STATE[k]) && v && typeof v === 'object') {
      state[k] = mergeState(state[k], v);
    } else {
      state[k] = v;
    }
  }
  if ((patch.dance && patch.dance.alignNow) || !state.dance.anchor) state.dance.anchor = Date.now();
  state.rev++;
  saveState();
  broadcast('state', statePayload());
}

function usersSummary() {
  const list = Object.values(users);
  const now = Date.now();
  const startOfDay = new Date().setHours(0, 0, 0, 0);
  return {
    total: list.length,
    active7: list.filter((u) => now - u.last < 7 * 86400000).length,
    today: list.filter((u) => u.first >= startOfDay).length,
    list: list.sort((a, b) => b.last - a.last).slice(0, 500),
  };
}

function settingsPublic() {
  return {
    moderation: !!config.moderation,
    guestUrl: guestUrl(),
    lanGuestUrl: lanGuestUrl(),
    publicUpload: !!config.publicUpload,
    tunnel: { ...tunnel.status },
    remote: { ...ngrok.status, hasToken: !!config.ngrokToken, domain: config.ngrokDomain || '', url: remotePanelUrl() },
    cf: { ...cftunnel.status, hasToken: !!config.cfToken, domain: config.cfDomain || '' },
    turn: { ...turn.status, configured: !!(config.turnKeyId && config.turnToken) },
    addresses: localAddresses(),
    port: PORT,
  };
}

// ---- So'rovlarni qayta ishlash ----
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let p;
  try {
    p = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, { error: 'Noto‘g‘ri manzil' });
  }
  const ip = clientIp(req);
  const M = req.method;
  if (fromInternet(req) && !allowedFromInternet(p, req)) return send(res, 404, { error: 'Bu sahifa internetdan yopiq' });

  try {
    // Boshqa saytlardan yuborilgan so'rovlarni rad etish
    if (M !== 'GET' && req.headers.origin) {
      let originHost = '';
      try { originHost = new URL(req.headers.origin).host; } catch {}
      if (originHost !== req.headers.host) return send(res, 403, { error: 'Ruxsat yo‘q' });
    }

    const sid = currentSessionId(req);

    if (p === '/') return redirect(res, '/control');
    if (p === '/login') {
      if (sid) return redirect(res, '/control');
      return serveFile(req, res, path.join(PUBLIC_DIR, 'login.html'));
    }
    if (p === '/display') return serveFile(req, res, path.join(PUBLIC_DIR, 'display.html'));

    if (p === '/events') {
      if (fromInternet(req) && !sid) return send(res, 401, { error: 'Avval tizimga kiring' }); // internetdan faqat parol bilan
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      const role = url.searchParams.get('role');
      res.write(`event: state\ndata: ${JSON.stringify(statePayload())}\n\n`);
      res.write(`event: photos\ndata: ${JSON.stringify(shownPhotos())}\n\n`);
      res.write(`event: quiz\ndata: ${JSON.stringify(quiz.displayState())}\n\n`);
      res.write(`event: race\ndata: ${JSON.stringify(race.displayState())}\n\n`);
      clients.add(res);
      if (role === 'display') displays.add(res);
      // Pult ochilganda ham yangilanishni tekshiramiz (ko'pi bilan 3 daqiqada bir marta)
      if (role === 'panel' && Date.now() - lastAuto.time > 3 * 60 * 1000) setTimeout(autoUpdateTick, 1500);
      res.write(`event: screens\ndata: ${JSON.stringify({ count: screenCount() })}\n\n`);
      broadcast('screens', { count: screenCount() });
      req.on('close', () => {
        clients.delete(res);
        displays.delete(res);
        broadcast('screens', { count: screenCount() });
      });
      return;
    }

    // ---- Jonli efir (kamera sahifasi: parol yoki maxfiy kalit bilan) ----
    if (p.startsWith('/live') || p.startsWith('/api/live/')) {
      const camOk = !!sid || liveKeyOk(url);
      if (p === '/live') {
        if (!camOk) return send(res, 403, '<meta charset="utf-8"><body style="font:18px system-ui;padding:30px;background:#111;color:#eee">Kirish taqiqlangan. Jonli efirni pultdagi «Jonli efir» tugmasi orqali oching.', 'text/html; charset=utf-8');
        return serveFile(req, res, path.join(PUBLIC_DIR, 'live.html'));
      }
      if (p === '/api/live/url' && sid) {
        // iPhone kamerani faqat https sahifaga beradi: ngrok yoki Cloudflare manzilini tanlaymiz
        if (viaRemotePanel(req)) return send(res, 200, { url: '/live' });
        if (tunnel.status.state === 'on' && tunnel.status.url) return send(res, 200, { url: `${tunnel.status.url}/live?k=${config.liveKey}` });
        if (isLocal(req)) return send(res, 200, { url: '/live' });
        return send(res, 200, { url: '', error: 'Internet tunneli ulanmagan. Suratlar → QR va ulanish bo‘limida «Mobil internet orqali»ni yoqing.' });
      }
      if (p === '/api/live/ice') {
        if (!camOk && fromInternet(req)) return send(res, 401, { error: 'Kalit noto‘g‘ri' });
        return send(res, 200, { iceServers: await turn.iceServers() });
      }
      if (p === '/api/live/events') {
        if (!camOk) return send(res, 401, { error: 'Kalit noto‘g‘ri' });
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write(': ok\n\n');
        liveCams.add(res);
        req.on('close', () => liveCams.delete(res));
        return;
      }
      if (p === '/api/live/begin' && M === 'POST') {
        if (!camOk) return send(res, 401, { error: 'Kalit noto‘g‘ri' });
        const b = await readJson(req);
        if (state.scene !== 'live') state.live.prevScene = state.scene;
        if ('rotate' in b) state.live.rotate = [0, 90, 180, 270].includes(+b.rotate) ? +b.rotate : 0;
        state.live.audio = !!b.audio;
        state.scene = 'live';
        state.rev++;
        saveState();
        broadcast('state', statePayload());
        broadcast('live', { type: 'start' });
        return send(res, 200, { ok: true });
      }
      if (p === '/api/live/fit' && M === 'POST') {
        if (!camOk) return send(res, 401, { error: 'Kalit noto‘g‘ri' });
        const fb = await readJson(req);
        if ('fit' in fb) state.live.fit = fb.fit === 'cover' ? 'cover' : 'contain';
        if ('rotate' in fb) state.live.rotate = [0, 90, 180, 270].includes(+fb.rotate) ? +fb.rotate : 0;
        state.rev++;
        saveState();
        broadcast('state', statePayload());
        return send(res, 200, { ok: true, fit: state.live.fit });
      }
      if (p === '/api/live/end' && M === 'POST') {
        if (!camOk) return send(res, 401, { error: 'Kalit noto‘g‘ri' });
        if (state.scene === 'live') state.scene = state.live.prevScene && state.live.prevScene !== 'live' ? state.live.prevScene : 'logo';
        state.rev++;
        saveState();
        broadcast('live', { type: 'stop' });
        broadcast('state', statePayload());
        return send(res, 200, { ok: true });
      }
      if (p === '/api/live/signal' && M === 'POST') {
        const m = await readJson(req);
        if (m.to === 'cam') {
          if (fromInternet(req)) return send(res, 403, { error: 'Ruxsat yo‘q' }); // faqat zaldagi ekran (ichki tarmoq) yuboradi
          toCams(m);
        } else {
          if (!camOk) return send(res, 401, { error: 'Kalit noto‘g‘ri' });
          broadcast('live', m);
        }
        return send(res, 200, { ok: true });
      }
      if (p.startsWith('/api/live/')) return send(res, 401, { error: 'Avval tizimga kiring' });
    }

    // ---- Ovoz poygasi: mehmonlar telefoni (parolsiz) ----
    if (p === '/race') return serveFile(req, res, path.join(PUBLIC_DIR, 'race.html'));
    if (p === '/api/race/state') return send(res, 200, { ...race.guestState(guestId(req, res)), logo: state.brand.logo || '' });
    if (p === '/api/race/level' && M === 'POST') {
      // Telefon sekundiga ~5 marta ovoz balandligini yuboradi, javobida o'z holatini oladi
      const gid = guestId(req, res);
      const b = await readJson(req);
      race.level(gid, b.v);
      return send(res, 200, race.guestState(gid));
    }
    if ((p === '/api/race/join' || p === '/api/race/leave') && M === 'POST') {
      const gid = guestId(req, res);
      if (!rateOk('r:' + gid, 60)) return send(res, 429, { error: 'Juda ko‘p so‘rov' });
      const b = await readJson(req);
      try {
        if (p === '/api/race/join') { race.join(gid, b.name, b.color); trackGuest(gid, { name: b.name }); }
        else race.leave(gid);
        return send(res, 200, race.guestState(gid));
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }

    // ---- Viktorina: mehmonlar telefoni (parolsiz) ----
    if (p === '/quiz') return serveFile(req, res, path.join(PUBLIC_DIR, 'quiz.html'));
    if (p === '/api/quiz/state') {
      // Cloudflare vaqtinchalik tunneli SSE oqimini ushlab qolishi mumkin — telefon shu manzilni so'rab turadi
      const gid = guestId(req, res);
      return send(res, 200, { ...quiz.guestState(gid), now: Date.now() });
    }
    if (p === '/api/quiz/events') {
      const gid = guestId(req, res);
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(`event: quiz\ndata: ${JSON.stringify({ ...quiz.guestState(gid), now: Date.now() })}\n\n`);
      quizClients.set(res, gid);
      req.on('close', () => quizClients.delete(res));
      return;
    }
    if ((p === '/api/quiz/join' || p === '/api/quiz/answer') && M === 'POST') {
      const gid = guestId(req, res);
      if (!rateOk('q:' + gid, 120)) return send(res, 429, { error: 'Juda ko‘p so‘rov' });
      const b = await readJson(req);
      try {
        if (p === '/api/quiz/join') { quiz.join(gid, b.name); trackGuest(gid, { name: b.name }); }
        else quiz.answer(gid, b.choice);
        return send(res, 200, { ok: true });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }

    // ---- Mehmonlar sahifasi (parolsiz) ----
    if (p === '/guest') return serveFile(req, res, path.join(PUBLIC_DIR, 'guest.html'));
    if (p === '/api/guest/info') {
      const gid = guestId(req, res);
      const u = trackGuest(gid, { visit: true });
      return send(res, 200, { lang: state.lang, brand: state.brand, moderation: !!config.moderation, name: u.name || '' });
    }
    if (p === '/api/guest/mine') {
      const gid = guestId(req, res);
      return send(res, 200, photos.filter((x) => x.from?.id === gid).map(({ id, url, type, status, time }) => ({ id, url, type, status, time })));
    }
    if (p === '/api/guest/upload' && M === 'POST') {
      const gid = guestId(req, res);
      if (!guestRateOk(gid, ip)) return send(res, 429, { error: 'too_many' });
      const author = (url.searchParams.get('author') || '').trim().slice(0, 40);
      const u = trackGuest(gid, { name: author });
      const up = await saveUpload(req, url, GUEST_DIR, '/uploads/guests/', MAX_GUEST_UPLOAD);
      u.uploads = (u.uploads || 0) + 1;
      saveUsers();
      const ph = addPhoto({
        ...up, from: { id: gid, name: u.name || 'Mehmon' },
        caption: (url.searchParams.get('caption') || '').trim().slice(0, 120),
        status: config.moderation ? 'pending' : 'shown',
      });
      return send(res, 200, { id: ph.id, status: ph.status });
    }

    // ---- Kirish API ----
    if (p === '/api/auth/status') {
      return send(res, 200, { hasPassword: !!config.passwordHash, isLocal: isLocal(req), loggedIn: !!sid });
    }

    if (p === '/api/auth/setup' && M === 'POST') {
      if (config.passwordHash) return send(res, 400, { error: 'Parol allaqachon o‘rnatilgan' });
      if (!isLocal(req)) return send(res, 403, { error: 'Parolni faqat kompyuterning o‘zida o‘rnatish mumkin' });
      const { password } = await readJson(req);
      if (!password || String(password).length < MIN_PASSWORD) return send(res, 400, { error: `Parol kamida ${MIN_PASSWORD} ta belgidan iborat bo‘lsin` });
      setPassword(password);
      createSession(req, res);
      return send(res, 200, { ok: true });
    }

    if (p === '/api/auth/login' && M === 'POST') {
      const wait = loginBlocked(ip);
      if (wait) return send(res, 429, { error: `Juda ko‘p noto‘g‘ri urinish. ${wait} soniyadan keyin qayta urining` });
      const { password } = await readJson(req);
      // Telefon klaviaturasi ba'zan oxiriga bo'sh joy qo'shadi — shuni ham qabul qilamiz
      if (!checkPassword(password) && !(typeof password === 'string' && checkPassword(password.trim()))) {
        loginFailed(ip);
        return send(res, 401, { error: 'Parol noto‘g‘ri' });
      }
      attempts.delete(ip);
      createSession(req, res);
      return send(res, 200, { ok: true });
    }

    if (p === '/api/auth/logout' && M === 'POST') {
      if (sid) {
        delete config.sessions[sid];
        saveConfig();
      }
      clearCookie(res);
      return send(res, 200, { ok: true });
    }

    // Zaldagi ekran (kompyuterning o'zi) pultga xabar yuboradi — masalan, YouTube videosi ochilmasa
    if (p === '/api/display/notice' && M === 'POST' && isLocal(req)) {
      const b = await readJson(req);
      broadcast('notice', { text: String(b.text || '').slice(0, 300) });
      return send(res, 200, { ok: true });
    }

    // ---- Shu yerdan pastdagi hamma narsa parol talab qiladi (ekran va statik fayllardan tashqari) ----
    const isPanel = p === '/control' || p === '/control.html';
    const open = p.startsWith('/uploads/') || (!p.startsWith('/api/') && !isPanel);
    if (!open && !sid) {
      if (isPanel) return redirect(res, '/login');
      return send(res, 401, { error: 'Avval tizimga kiring' });
    }

    if (isPanel) return serveFile(req, res, path.join(PUBLIC_DIR, 'control.html'));

    if (p === '/api/auth/sessions' && M === 'GET') {
      const list = Object.entries(config.sessions).map(([id, s]) => ({ ...s, current: id === sid })).sort((a, b) => b.lastSeen - a.lastSeen);
      return send(res, 200, list);
    }

    if (p === '/api/auth/change' && M === 'POST') {
      const { current, next } = await readJson(req);
      if (!checkPassword(current)) return send(res, 400, { error: 'Joriy parol noto‘g‘ri' });
      const minLen = (config.ngrokDomain || config.cfDomain) ? 8 : MIN_PASSWORD; // pult internetdan ochiq bo'lsa, kuchliroq parol
      if (!next || String(next).length < minLen) return send(res, 400, { error: `Yangi parol kamida ${minLen} ta belgidan iborat bo‘lsin` });
      setPassword(next);
      config.sessions = { [sid]: config.sessions[sid] };
      saveConfig();
      return send(res, 200, { ok: true });
    }

    if (p === '/api/auth/logout-others' && M === 'POST') {
      config.sessions = { [sid]: config.sessions[sid] };
      saveConfig();
      return send(res, 200, { ok: true });
    }

    // ---- Ekran holati ----
    if (p === '/api/state' && M === 'GET') return send(res, 200, statePayload());
    if (p === '/api/state' && M === 'POST') {
      applyStatePatch(await readJson(req));
      return send(res, 200, statePayload());
    }
    if (p === '/api/reload' && M === 'POST') {
      broadcast('reload', {});
      return send(res, 200, { ok: true });
    }

    if (p === '/api/upload' && M === 'POST') {
      return send(res, 200, await saveUpload(req, url, UPLOAD_DIR, '/uploads/'));
    }
    // Katta fayllar (telefondan video) bo'laklab yuklanadi: har bo'lak alohida so'rov —
    // Cloudflare 100 MB chegarasi va sekin internetdagi uzilishlar halaqit bermaydi.
    if (p === '/api/upload/part' && M === 'POST') {
      const id = String(url.searchParams.get('up') || ''), i = parseInt(url.searchParams.get('i'), 10);
      if (!/^[a-z0-9]{6,40}$/.test(id) || !(i >= 0 && i < 2000)) return send(res, 400, { error: 'Noto‘g‘ri so‘rov' });
      const dir = path.join(PARTS_DIR, id); fs.mkdirSync(dir, { recursive: true });
      const data = await readBody(req, 16 * 1024 * 1024);
      fs.writeFileSync(path.join(dir, String(i)), data);
      return send(res, 200, { ok: true, i, size: data.length });
    }
    if (p === '/api/upload/done' && M === 'POST') {
      const id = String(url.searchParams.get('up') || ''), n = parseInt(url.searchParams.get('n'), 10);
      if (!/^[a-z0-9]{6,40}$/.test(id) || !(n > 0 && n <= 2000)) return send(res, 400, { error: 'Noto‘g‘ri so‘rov' });
      const { base, ext } = safeName(url.searchParams.get('name') || 'fayl');
      if (![...IMAGE_EXT, ...VIDEO_EXT].includes(ext)) return send(res, 400, { error: 'Faqat rasm yoki video fayl yuklash mumkin' });
      const dir = path.join(PARTS_DIR, id);
      for (let k = 0; k < n; k++) if (!fs.existsSync(path.join(dir, String(k)))) return send(res, 400, { error: 'Fayl to‘liq yetib kelmadi, qayta yuklang' });
      const name = `${base}_${newId()}${ext}`, out = path.join(UPLOAD_DIR, name);
      let total = 0;
      for (let k = 0; k < n; k++) { const b = fs.readFileSync(path.join(dir, String(k))); total += b.length; if (total > MAX_UPLOAD) { fs.rmSync(dir, { recursive: true, force: true }); try { fs.unlinkSync(out); } catch {} return send(res, 400, { error: 'Fayl juda katta (500 MB dan oshmasin)' }); } fs.appendFileSync(out, b); }
      fs.rmSync(dir, { recursive: true, force: true });
      return send(res, 200, { url: '/uploads/' + encodeURIComponent(name), type: VIDEO_EXT.includes(ext) ? 'video' : 'image' });
    }

    // ---- Mehmonlar suratlari ----
    if (p === '/api/photos' && M === 'GET') return send(res, 200, photos);
    if (p === '/api/photos/add' && M === 'POST') {
      const up = await saveUpload(req, url, GUEST_DIR, '/uploads/guests/');
      return send(res, 200, addPhoto({ ...up, from: { name: 'Admin' }, status: 'shown' }));
    }
    if (p.startsWith('/api/photos/')) {
      const id = p.slice('/api/photos/'.length);
      const ph = photos.find((x) => x.id === id);
      if (!ph) return send(res, 404, { error: 'Surat topilmadi' });
      if (M === 'POST') {
        const b = await readJson(req);
        for (const k of ['status', 'caption', 'layout']) if (k in b) ph[k] = b[k];
        savePhotos();
        photosChanged();
        return send(res, 200, ph);
      }
      if (M === 'DELETE') {
        photos = photos.filter((x) => x.id !== id);
        savePhotos();
        const file = path.join(UPLOAD_DIR, decodeURIComponent(ph.url.replace(/^\/uploads\//, '')));
        if (insideDir(UPLOAD_DIR, file)) fs.rmSync(file, { force: true });
        photosChanged();
        return send(res, 200, { ok: true });
      }
    }

    // ---- Shablonlar (Yozuv va Tavallud) ----
    const tm = /^\/api\/templates\/(text|birthday)(?:\/([\w-]+))?$/.exec(p);
    if (tm) {
      const kind = tm[1];
      if (!templates[kind]) templates[kind] = [];
      if (M === 'GET') return send(res, 200, templates[kind]);
      if (M === 'POST') {
        const item = { ...(await readJson(req)), id: newId() };
        templates[kind].unshift(item);
        templates[kind] = templates[kind].slice(0, 100);
        saveTemplates();
        return send(res, 200, item);
      }
      if (M === 'DELETE' && tm[2]) {
        templates[kind] = templates[kind].filter((t) => t.id !== tm[2]);
        saveTemplates();
        return send(res, 200, { ok: true });
      }
    }

    // ---- Sozlamalar ----
    if (p === '/api/settings' && M === 'GET') return send(res, 200, settingsPublic());
    if (p === '/api/settings' && M === 'POST') {
      const b = await readJson(req);
      if ('moderation' in b) config.moderation = !!b.moderation;
      if ('ngrok' in b) {
        const n = b.ngrok || {};
        if (n.off) {
          delete config.ngrokToken;
          delete config.ngrokDomain;
          saveConfig();
          ngrok.stop();
        } else {
          const domain = String(n.domain || config.ngrokDomain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
          const token = String(n.token || '').trim() || config.ngrokToken;
          if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return send(res, 400, { error: 'Manzil noto‘g‘ri (masalan: uno-pult.ngrok-free.app)' });
          if (!token || token.length < 20) return send(res, 400, { error: 'Token noto‘g‘ri' });
          config.ngrokDomain = domain;
          config.ngrokToken = token;
          saveConfig();
          ngrok.start(token, domain);
        }
      }
      if ('cloudflare' in b) {
        const n = b.cloudflare || {};
        if (n.off) {
          delete config.cfToken;
          delete config.cfDomain;
          saveConfig();
          cftunnel.stop();
        } else {
          const domain = String(n.domain || config.cfDomain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
          const token = extractToken(n.token) || config.cfToken;
          if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return send(res, 400, { error: 'Manzil noto‘g‘ri (masalan: pult.sizningdomen.uz)' });
          if (!token) return send(res, 400, { error: 'Token topilmadi. Cloudflare sahifasidagi «eyJ…» bilan boshlanadigan uzun yozuvni nusxalang' });
          config.cfDomain = domain;
          config.cfToken = token;
          saveConfig();
          cftunnel.start(token, domain);
        }
      }
      if ('turn' in b) {
        const n = b.turn || {};
        if (n.off) {
          delete config.turnKeyId; delete config.turnToken;
          saveConfig(); turn.reset();
        } else {
          const k = parseTurn(n.id, n.token);
          if (!k.id) return send(res, 400, { error: 'Turn Token ID topilmadi (32 belgili harf-raqam)' });
          if (!k.token) return send(res, 400, { error: 'API Token topilmadi' });
          config.turnKeyId = k.id; config.turnToken = k.token;
          saveConfig();
          const st = await turn.test();
          if (st.state === 'error') return send(res, 400, { error: st.error });
        }
      }
      if ('publicUpload' in b) {
        config.publicUpload = !!b.publicUpload;
        saveConfig();
        config.publicUpload ? tunnel.start() : tunnel.stop();
        broadcast('state', statePayload());
      }
      saveConfig();
      return send(res, 200, settingsPublic());
    }

    if (p === '/api/users' && M === 'GET') return send(res, 200, usersSummary());

    // ---- Ovoz poygasi: boshqaruv (pult) ----
    if (p === '/api/race' && M === 'GET') return send(res, 200, { state: race.displayState(), raceUrl: raceUrl(), secure: raceSecure() });
    if (p === '/api/race/control' && M === 'POST') {
      const b = await readJson(req);
      try {
        race.control(b.action, b);
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
      if (b.action === 'open' && state.scene !== 'race') { state.racePrev = state.scene; state.scene = 'race'; }
      if (b.action === 'close' && state.scene === 'race') state.scene = state.racePrev && state.racePrev !== 'race' ? state.racePrev : 'logo';
      if (b.action === 'open' && quiz.phase !== 'idle') quiz.control('close');
      state.rev++;
      saveState();
      broadcast('state', statePayload());
      return send(res, 200, { ok: true, state: race.displayState(), raceUrl: raceUrl(), secure: raceSecure() });
    }

    // ---- Viktorina: boshqaruv (pult) ----
    if (p === '/api/quiz' && M === 'GET') return send(res, 200, { questions: quiz.questions(), state: quiz.displayState(), quizUrl: quizUrl() });
    if (p === '/api/quiz/questions' && M === 'POST') return send(res, 200, { questions: quiz.setQuestions((await readJson(req)).questions) });
    if (p === '/api/quiz/control' && M === 'POST') {
      const { action } = await readJson(req);
      try {
        quiz.control(action);
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
      // O'yin ochilganda ekran viktorinaga o'tadi, yopilganda oldingi sahnaga qaytadi
      if (action === 'open' && state.scene !== 'quiz') { state.quizPrev = state.scene; state.scene = 'quiz'; }
      if (action === 'close' && state.scene === 'quiz') state.scene = state.quizPrev && state.quizPrev !== 'quiz' ? state.quizPrev : 'logo';
      state.rev++;
      saveState();
      broadcast('state', statePayload());
      return send(res, 200, { ok: true, state: quiz.displayState() });
    }

    // ---- Telefondan yangilash ----
    if (p === '/api/update/check' && M === 'GET') {
      const base = { version: VERSION, local: updater.localVersion(), hasToken: !!config.githubToken, autoUpdate: !!config.autoUpdate, lastAuto };
      try { return send(res, 200, { ...base, ...(await updater.check()) }); }
      catch (e) { return send(res, 200, { ...base, error: e.message }); }
    }
    if (p === '/api/update/auto' && M === 'POST') {
      config.autoUpdate = !!(await readJson(req)).on;
      saveConfig();
      return send(res, 200, { ok: true, autoUpdate: config.autoUpdate });
    }
    if (p === '/api/update/token' && M === 'POST') {
      updater.setToken((await readJson(req)).token || '');
      return send(res, 200, { ok: true, hasToken: !!config.githubToken });
    }
    if (p === '/api/update/apply' && M === 'POST') {
      try {
        const remote = await updater.apply();
        send(res, 200, { ok: true, remote });
        console.log('\n  Yangilandi: ' + (remote.message || remote.sha) + '. Dastur qayta ishga tushmoqda…\n');
        setTimeout(() => process.exit(42), 700); // start.bat 42-kodni ko'rib, dasturni qayta ishga tushiradi
      } catch (e) {
        send(res, 500, { error: e.message });
      }
      return;
    }

    if (p === '/api/info') return send(res, 200, { version: VERSION, port: PORT, addresses: localAddresses(), screens: screenCount() });

    if (p.startsWith('/uploads/')) {
      const file = path.join(UPLOAD_DIR, p.slice('/uploads/'.length));
      if (!insideDir(UPLOAD_DIR, file)) return send(res, 400, { error: 'Noto‘g‘ri fayl' });
      return serveFile(req, res, file);
    }

    const file = path.join(PUBLIC_DIR, p);
    if (insideDir(PUBLIC_DIR, file)) return serveFile(req, res, file);
    send(res, 404, { error: 'Topilmadi' });
  } catch (e) {
    send(res, e.code === 400 ? 400 : 500, { error: e.message });
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`\n  XATO: ${PORT}-port band — UNO Monitor (eski versiyasi) allaqachon ishlab turibdi.`);
    console.log('  Boshqa qora oynalarni yoping (yoki kompyuterni qayta yoqing) va start.bat ni qayta ishga tushiring.\n');
  } else {
    console.log('\n  XATO: ' + e.message + '\n');
  }
  process.exit(1);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  UNO Monitor ishga tushdi (versiya ${VERSION})\n`);
  // autostart.bat orqali (kompyuter yoqilganda) ishga tushsa — ekran va pult oynalarini ochamiz
  if (process.env.UNO_AUTOSTART === '1') setTimeout(() => { try { launchWindows(PORT); } catch (e) { console.log('  [!] Oynalarni ochib bo‘lmadi: ' + e.message); } }, 2500);
  console.log(`  Boshqaruv paneli:   http://localhost:${PORT}/control`);
  console.log(`  Zaldagi ekran:      http://localhost:${PORT}/display`);
  for (const ip of localAddresses()) console.log(`  iPhone'dan (Wi-Fi): http://${ip}:${PORT}/control`);
  if (!config.passwordHash) console.log('\n  DIQQAT: parol hali o‘rnatilmagan. Boshqaruv panelini shu kompyuterda ochib, parol o‘rnating.');
  console.log(`  Mehmonlar sahifasi (Wi-Fi): ${lanGuestUrl()}`);
  if (config.publicUpload) tunnel.start();
  if (config.ngrokToken && config.ngrokDomain) ngrok.start(config.ngrokToken, config.ngrokDomain);
  if (config.cfToken && config.cfDomain) cftunnel.start(config.cfToken, config.cfDomain);
  // ngrok-sozlash.bat yozgan faylni kuzatamiz (brauzersiz sozlash uchun)
  setInterval(applyNgrokFile, 3000);
  applyNgrokFile();
  // Avtomatik yangilanish: ishga tushgandan 1 daqiqa keyin, so'ng har 30 daqiqada
  setTimeout(autoUpdateTick, Number(process.env.AUTO_UPDATE_DELAY_MS) || 60 * 1000);
  setInterval(autoUpdateTick, 10 * 60 * 1000); // har 10 daqiqada (GitHub cheklasa, commit lentasidan o'qiladi)
  console.log('\n  To‘xtatish uchun: Ctrl + C\n');
});
