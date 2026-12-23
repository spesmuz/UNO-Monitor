// UNO Monitor — UNO Samolyot poygasi: mehmonlar telefoniga qichqiradi, kim balandroq bo'lsa,
// uning samolyotchasi katta ekranda tezroq uchadi (UNO Airways uslubida).
'use strict';

const COLORS = [
  { id: 'black', name: 'Qora', hex: '#454b57' },
  { id: 'red', name: 'Qizil', hex: '#e5484d' },
  { id: 'blue', name: 'Ko‘k', hex: '#3e8bf5' },
  { id: 'yellow', name: 'Sariq', hex: '#f5c531' },
  { id: 'green', name: 'Yashil', hex: '#3fbf6f' },
  { id: 'purple', name: 'Binafsha', hex: '#9b6cf2' },
  { id: 'orange', name: 'To‘q sariq', hex: '#ff8a3d' },
  { id: 'pink', name: 'Pushti', hex: '#ff5d9e' },
  { id: 'cyan', name: 'Feruza', hex: '#2ec9d6' },
  { id: 'lime', name: 'Och yashil', hex: '#a6e04a' },
  { id: 'white', name: 'Oq', hex: '#f1f1f1' },
  { id: 'brown', name: 'Jigarrang', hex: '#b9814f' },
  { id: 'navy', name: 'To‘q ko‘k', hex: '#4a5fd1' },
];
const MAX_PLAYERS = 150; // ranglar takrorlanishi mumkin — ekranda ism bilan ajratiladi
const finalSize = (n) => (n > 12 ? 10 : 3); // finalga: ko'p o'yinchi bo'lsa top-10, oz bo'lsa top-3
const TICK = 100;            // ms
const COUNTDOWN = 3500;      // 3-2-1 + "Qichqiring!"
const MAX_RACE = 360 * 1000; // hech kim yetib bormasa ham 6 daqiqada tugaydi
const STALE = 1200;          // telefondan shuncha vaqt xabar kelmasa — ovoz 0

function createRace({ onChange, onTick }) {
  const st = { phase: 'idle', mode: 'plane', round: 1, game: 0, seconds: 80, startAt: 0, endedAt: 0, winner: '' };
  let players = {}; // gid -> { name, color, progress, level, lastAt, finishedAt, out }
  let timer = null;
  let results = [];
  let joinSeq = 0;
  let rankCache = null; // poyga paytida har tick'da yangilanadi (100 ta telefon so'rovi uchun qayta saralamaymiz)

  // Bir xil ismlar: qo'shilish tartibida raqamlanadi — Nodir 1, Nodir 2, Nodir 3 (bitta bo'lsa raqamsiz)
  function renumber() {
    const groups = {};
    for (const p of Object.values(players)) (groups[p.base.toLowerCase()] = groups[p.base.toLowerCase()] || []).push(p);
    for (const g of Object.values(groups)) {
      g.sort((a, b) => a.joinedAt - b.joinedAt);
      g.forEach((p, i) => { p.name = g.length > 1 ? `${g[0].base} ${i + 1}` : p.base; });
    }
  }
  const active = () => Object.entries(players).filter(([, p]) => !p.out);
  const ranking = () => active().map(([id, p]) => ({ id, ...p })).sort((a, b) =>
    (a.finishedAt && b.finishedAt ? a.finishedAt - b.finishedAt : 0) || b.progress - a.progress);

  function finish() {
    clearInterval(timer); timer = null;
    st.phase = 'finish';
    st.endedAt = Date.now();
    rankCache = null;
    results = ranking().map((p) => ({ id: p.id, name: p.name, color: p.color, progress: Math.round(p.progress) }));
    st.winner = results[0] ? results[0].name : '';
    for (const p of Object.values(players)) p.level = 0;
    onChange();
  }

  function tick() {
    const now = Date.now();
    if (now < st.startAt) return;
    if (st.phase === 'countdown') { st.phase = 'race'; onChange(); }
    // Tezlik: to'liq ovoz (1.0) bilan marra `seconds` soniyada; past ovoz ancha sekin (daraja 1.4)
    const perTick = (100 / st.seconds) * (TICK / 1000);
    let done = false;
    for (const [, p] of active()) {
      const lvl = now - p.lastAt < STALE ? p.level : 0;
      p.shown = (p.shown || 0) * 0.6 + lvl * 0.4;
      if (p.finishedAt) continue;
      p.progress = Math.min(100, p.progress + perTick * Math.pow(lvl, 1.4));
      if (p.progress >= 100) { p.finishedAt = now; done = true; }
    }
    rankCache = null;
    if (done || now - st.startAt > MAX_RACE) return finish();
    onTick();
  }

  function resetProgress() {
    for (const p of Object.values(players)) Object.assign(p, { progress: 0, level: 0, shown: 0, finishedAt: 0 });
    results = []; st.winner = '';
  }

  const api = {
    COLORS,
    get phase() { return st.phase; },
    control(action, opts = {}) {
            if (opts.seconds) st.seconds = Math.max(10, Math.min(180, Number(opts.seconds) || 80));
      if (action === 'open') {
        clearInterval(timer); timer = null;
        players = {}; results = [];
        Object.assign(st, { phase: 'lobby', round: 1, game: st.game + 1, startAt: 0, endedAt: 0, winner: '', finalN: 0 });
      } else if (action === 'start' || action === 'again') {
        if (st.phase === 'idle') throw new Error('Avval poygani oching');
        if (st.phase === 'race' || st.phase === 'countdown') return;
        if (!active().length) throw new Error('Hali hech kim qo‘shilmadi');
        resetProgress();
        st.phase = 'countdown';
        st.startAt = Date.now() + COUNTDOWN;
        clearInterval(timer); timer = setInterval(tick, TICK);
      } else if (action === 'final') {
        // Ikkinchi tur: oxirgi poyganing eng yaxshilari (top-3 yoki top-10)
        if (!results.length) throw new Error('Avval birinchi poygani o‘tkazing');
        st.finalN = finalSize(results.length);
        const top = new Set(results.slice(0, st.finalN).map((r) => r.id));
        for (const [id, p] of Object.entries(players)) p.out = !top.has(id);
        st.round = 2;
        resetProgress();
        st.phase = 'countdown';
        st.startAt = Date.now() + COUNTDOWN + 1500;
        clearInterval(timer); timer = setInterval(tick, TICK);
      } else if (action === 'stop') {
        if (st.phase === 'race' || st.phase === 'countdown') return finish();
      } else if (action === 'lobby') {
        // Hammani qaytarib, yangi qatnashchilarni ham qabul qilish
        clearInterval(timer); timer = null;
        for (const p of Object.values(players)) p.out = false;
        resetProgress();
        Object.assign(st, { phase: 'lobby', round: 1, finalN: 0 });
      } else if (action === 'close') {
        clearInterval(timer); timer = null;
        st.phase = 'idle';
      } else if (action !== 'settings') {
        throw new Error('Noma’lum buyruq');
      }
      rankCache = null;
      onChange();
    },
    join(gid, name, color) {
      if (st.phase === 'idle') throw new Error('Poyga hozir o‘tkazilmayapti');
      name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!name) throw new Error('Ismingizni yozing');
      const c = COLORS.find((x) => x.id === color);
      if (!c) throw new Error('Rang tanlang');
      if (!players[gid]) {
        if (Object.keys(players).length >= MAX_PLAYERS) throw new Error(`Poyga to‘ldi (${MAX_PLAYERS} kishi). Keyingi poygada qatnashing`);
        if (st.phase !== 'lobby' && st.phase !== 'finish') throw new Error('Poyga ketyapti — keyingisiga qo‘shiling');
        rankCache = null;
        players[gid] = { name, base: name, joinedAt: ++joinSeq, color: c.id, progress: 0, level: 0, shown: 0, lastAt: 0, finishedAt: 0, out: st.round === 2 };
      } else {
        if (players[gid].base !== name) { players[gid].base = name; players[gid].joinedAt = ++joinSeq; }
        if (st.phase === 'lobby' || st.phase === 'finish') players[gid].color = c.id;
      }
      renumber();
      onChange();
    },
    leave(gid) {
      if (players[gid] && (st.phase === 'lobby' || st.phase === 'finish')) { delete players[gid]; renumber(); rankCache = null; onChange(); }
    },
    level(gid, v) {
      const p = players[gid];
      if (!p) return;
      const now = Date.now();
      if (now - p.lastAt < 80) return; // juda tez-tez yuborilsa — e'tiborsiz
      p.level = Math.max(0, Math.min(1, Number(v) || 0));
      p.lastAt = now;
    },
    displayState() {
      const now = Date.now();
      const list = Object.values(players).filter((p) => !p.out);
      return {
        phase: st.phase, mode: st.mode, round: st.round, game: st.game, seconds: st.seconds, startAt: st.startAt, now,
        max: MAX_PLAYERS,
        players: list.map((p) => {
          const c = COLORS.find((x) => x.id === p.color) || COLORS[0];
          return { name: p.name, color: c.hex, progress: Math.round(p.progress * 10) / 10, level: Math.round((p.shown || 0) * 100) / 100,
            live: now - p.lastAt < STALE, done: !!p.finishedAt };
        }),
        winner: st.winner,
        total: Object.keys(players).length,
        finalN: st.finalN || finalSize(results.length),
        results: results.slice(0, 12).map((r) => ({ name: r.name, color: (COLORS.find((x) => x.id === r.color) || COLORS[0]).hex, progress: r.progress })),
        canFinal: st.phase === 'finish' && st.round === 1 && results.length > finalSize(results.length),
      };
    },
    guestState(gid) {
      const p = players[gid];
      const rank = rankCache || (rankCache = ranking());
      const pos = p ? rank.findIndex((r) => r.id === gid) : -1;
      const resPos = results.findIndex((r) => r.id === gid);
      return {
        phase: st.phase, mode: st.mode, round: st.round, game: st.game, startAt: st.startAt, now: Date.now(),
        colors: COLORS,
        me: p ? { name: p.name, color: p.color, progress: Math.round(p.progress), out: !!p.out, rank: (st.phase === 'finish' ? resPos : pos) + 1, players: rank.length } : null,
        winner: st.winner,
      };
    },
  };
  return api;
}

module.exports = { createRace };
