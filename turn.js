// Cloudflare TURN ("video ko'prigi"): telefon mobil internetda bo'lsa ham jonli efir videosi
// zaldagi kompyuterga yetib borishi uchun. Kalit (Key ID + API token) faqat config.json'da saqlanadi,
// brauzerlarga esa 24 soatlik vaqtinchalik login/parol beriladi.
const STUN_ONLY = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const TTL = 24 * 3600;

// Cloudflare ko'rsatgan curl buyrug'ini ham, alohida ID/tokenni ham tushunamiz
function parseTurn(idText, tokenText) {
  const all = `${idText || ''} ${tokenText || ''}`;
  const id = (all.match(/keys\/([a-f0-9]{32})/i) || [])[1] || (String(idText || '').trim().match(/^[a-f0-9]{32}$/i) || [])[0] || '';
  const token = (all.match(/Bearer\s+([A-Za-z0-9_\-.]{20,})/) || [])[1] || (String(tokenText || '').trim().match(/^[A-Za-z0-9_\-.]{20,}$/) || [])[0] || '';
  return { id: id.toLowerCase(), token };
}

function createTurn({ getKey, onChange }) {
  let cache = null; // { servers, until }
  const status = { state: 'off', error: '' };
  const set = (s) => { Object.assign(status, s); onChange && onChange({ ...status }); };

  async function fetchServers(key) {
    const base = `https://rtc.live.cloudflare.com/v1/turn/keys/${key.id}/credentials`;
    const opts = { method: 'POST', headers: { Authorization: `Bearer ${key.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TTL }), signal: AbortSignal.timeout(10000) };
    let r = await fetch(`${base}/generate-ice-servers`, opts);
    if (r.status === 404) r = await fetch(`${base}/generate`, { ...opts, signal: AbortSignal.timeout(10000) });
    if (r.status === 401 || r.status === 403) throw new Error('Cloudflare kalitni qabul qilmadi — Key ID yoki API tokenni tekshiring');
    if (!r.ok) throw new Error(`Cloudflare TURN javobi: HTTP ${r.status}`);
    const j = await r.json();
    let list = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
    // 53-port (DNS) brauzerlarda bloklanadi — olib tashlaymiz
    list = list.map((s) => ({ ...s, urls: [].concat(s.urls || []).filter((u) => !/:53(\?|$)/.test(u)) })).filter((s) => s.urls.length);
    if (!list.some((s) => s.urls.some((u) => /^turns?:/.test(u)))) throw new Error('Cloudflare TURN manzil bermadi');
    return [{ urls: 'stun:stun.l.google.com:19302' }, ...list];
  }

  async function iceServers() {
    const key = getKey();
    if (!key) return STUN_ONLY;
    if (cache && cache.until > Date.now()) return cache.servers;
    try {
      const servers = await fetchServers(key);
      cache = { servers, until: Date.now() + (TTL / 2) * 1000 };
      set({ state: 'on', error: '' });
      return servers;
    } catch (e) {
      const msg = /fetch failed|abort|timeout|ENOTFOUND|ECONN/i.test(String(e && (e.message || e.name))) ? 'Cloudflare TURN serveriga ulanib bo‘lmadi (kompyuter internetini tekshiring)' : (e.message || String(e));
      set({ state: 'error', error: msg });
      return STUN_ONLY;
    }
  }

  // Saqlashda tekshirish
  async function test() { cache = null; await iceServers(); return { ...status }; }
  function reset() { cache = null; set({ state: getKey() ? 'wait' : 'off', error: '' }); }
  return { iceServers, test, reset, status };
}

module.exports = { createTurn, parseTurn, STUN_ONLY };
