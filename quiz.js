// UNO Monitor — Viktorina: savollar katta ekranda, mehmonlar telefondan javob beradi.
'use strict';

const fs = require('fs');

const SAMPLE = [
  { q: 'UNO restoranining to‘liq nomi qanday?', options: ['UNO Lounge', 'UNO Airways Restaurant', 'UNO Family Cafe', 'UNO Sky Bar'], correct: 1, time: 20 },
  { q: 'O‘zbekiston poytaxti qaysi shahar?', options: ['Samarqand', 'Buxoro', 'Toshkent', 'Xiva'], correct: 2, time: 15 },
  { q: 'Bir yilda nechta oy bor?', options: ['10', '11', '12', '13'], correct: 2, time: 10 },
  { q: 'Qaysi sayyora Quyoshga eng yaqin?', options: ['Venera', 'Merkuriy', 'Mars', 'Yer'], correct: 1, time: 15 },
  { q: 'Futbol jamoasida maydonda nechta o‘yinchi bo‘ladi?', options: ['9', '10', '11', '12'], correct: 2, time: 15 },
];

function clean(q) {
  const options = (Array.isArray(q.options) ? q.options : []).slice(0, 4).map((o) => String(o || '').trim().slice(0, 80));
  while (options.length < 4) options.push('');
  return {
    q: String(q.q || '').trim().slice(0, 200),
    options,
    correct: Math.max(0, Math.min(3, Number(q.correct) || 0)),
    time: Math.max(5, Math.min(60, Number(q.time) || 20)),
  };
}

function createQuiz({ file, onChange }) {
  let questions;
  try { questions = JSON.parse(fs.readFileSync(file, 'utf8')).map(clean); } catch { questions = SAMPLE.map(clean); }

  const st = { phase: 'idle', idx: -1, startedAt: 0, endsAt: 0, game: 0 }; // idle | lobby | question | reveal | leaderboard | final
  let players = {}; // gid -> { name, score, last: { points, correct, choice } }
  let answers = {}; // gid -> { choice, ms }
  let timer = null;

  const save = () => fs.writeFileSync(file, JSON.stringify(questions, null, 2));
  const playable = () => questions.filter((q) => q.q && q.options.filter(Boolean).length >= 2);
  const cur = () => playable()[st.idx] || null;

  function ranking() {
    return Object.entries(players).map(([id, p]) => ({ id, name: p.name, score: p.score })).sort((a, b) => b.score - a.score);
  }

  function counts() {
    const c = [0, 0, 0, 0];
    for (const a of Object.values(answers)) if (c[a.choice] != null) c[a.choice]++;
    return c;
  }

  function reveal() {
    if (st.phase !== 'question') return;
    clearTimeout(timer);
    const q = cur();
    const dur = q.time * 1000;
    for (const [gid, p] of Object.entries(players)) {
      const a = answers[gid];
      const correct = !!a && a.choice === q.correct;
      // To'g'ri javob: 500 ball + tezlik uchun 500 gacha qo'shimcha
      const points = correct ? Math.round(500 + 500 * Math.max(0, 1 - a.ms / dur)) : 0;
      p.score += points;
      p.last = { points, correct, choice: a ? a.choice : -1 };
    }
    st.phase = 'reveal';
    onChange();
  }

  function startQuestion() {
    const list = playable();
    if (st.idx >= list.length) { st.phase = 'final'; onChange(); return; }
    answers = {};
    for (const p of Object.values(players)) p.last = null;
    const q = list[st.idx];
    st.phase = 'question';
    st.startedAt = Date.now() + 1500; // 1.5 soniya savolni o'qib olish uchun
    st.endsAt = st.startedAt + q.time * 1000;
    clearTimeout(timer);
    timer = setTimeout(reveal, st.endsAt - Date.now() + 300);
    onChange();
  }

  const api = {
    get phase() { return st.phase; },
    questions: () => questions,
    setQuestions(list) {
      questions = (Array.isArray(list) ? list : []).slice(0, 100).map(clean);
      save();
      onChange();
      return questions;
    },
    control(action) {
      const total = playable().length;
      if (action === 'open') {
        if (!total) throw new Error('Avval kamida bitta savol qo‘shing');
        clearTimeout(timer);
        players = {}; answers = {};
        Object.assign(st, { phase: 'lobby', idx: -1, startedAt: 0, endsAt: 0, game: st.game + 1 });
      } else if (action === 'next') {
        if (st.phase === 'idle') throw new Error('Avval o‘yinni oching');
        if (st.phase === 'question') reveal();
        st.idx++;
        return startQuestion();
      } else if (action === 'reveal') {
        reveal();
        return;
      } else if (action === 'leaderboard') {
        if (st.phase === 'question') reveal();
        st.phase = 'leaderboard';
      } else if (action === 'finish') {
        if (st.phase === 'question') reveal();
        st.phase = 'final';
      } else if (action === 'close') {
        clearTimeout(timer);
        st.phase = 'idle';
      } else {
        throw new Error('Noma’lum buyruq');
      }
      onChange();
    },
    join(gid, name) {
      if (st.phase === 'idle') throw new Error('O‘yin hozir o‘tkazilmayapti');
      name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 20);
      if (!name) throw new Error('Ismingizni yozing');
      if (!players[gid]) players[gid] = { name, score: 0, last: null };
      else players[gid].name = name;
      onChange();
    },
    answer(gid, choice) {
      if (st.phase !== 'question') throw new Error('Hozir javob qabul qilinmaydi');
      if (!players[gid]) throw new Error('Avval o‘yinga qo‘shiling');
      if (answers[gid]) return; // birinchi javob hisoblanadi
      const now = Date.now();
      if (now < st.startedAt) throw new Error('Biroz kuting…');
      choice = Number(choice);
      if (!(choice >= 0 && choice <= 3) || !cur().options[choice]) throw new Error('Noto‘g‘ri javob');
      answers[gid] = { choice, ms: now - st.startedAt };
      // Hamma javob bergan bo'lsa — kutmasdan natijani ko'rsatamiz
      if (Object.keys(answers).length >= Object.keys(players).length) setTimeout(reveal, 600);
      onChange();
    },
    // Katta ekran va pult uchun
    displayState() {
      const q = cur();
      const rank = ranking();
      return {
        phase: st.phase, idx: st.idx, total: playable().length, game: st.game,
        startedAt: st.startedAt, endsAt: st.endsAt,
        players: rank.length, names: rank.slice(-40).map((r) => r.name),
        answered: Object.keys(answers).length,
        question: q && st.phase !== 'lobby' ? { q: q.q, options: q.options, time: q.time } : null,
        correct: st.phase === 'reveal' && q ? q.correct : null,
        counts: st.phase === 'reveal' ? counts() : null,
        leaderboard: rank.slice(0, 10).map(({ name, score }) => ({ name, score })),
      };
    },
    // Har bir mehmonning telefoni uchun
    guestState(gid) {
      const q = cur();
      const p = players[gid];
      const rank = ranking();
      const pos = rank.findIndex((r) => r.id === gid);
      return {
        phase: st.phase, idx: st.idx, total: playable().length, game: st.game,
        startedAt: st.startedAt, endsAt: st.endsAt,
        question: q && (st.phase === 'question' || st.phase === 'reveal') ? { q: q.q, options: q.options } : null,
        correct: st.phase === 'reveal' && q ? q.correct : null,
        me: p ? { name: p.name, score: p.score, rank: pos + 1, players: rank.length, last: p.last, answered: answers[gid] ? answers[gid].choice : null } : null,
        top: st.phase === 'leaderboard' || st.phase === 'final' ? rank.slice(0, 5).map(({ name, score }) => ({ name, score })) : null,
      };
    },
  };
  return api;
}

module.exports = { createQuiz };
