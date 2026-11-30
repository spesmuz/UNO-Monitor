// UNO Monitor — Telegram bot: mehmonlar surat/video yuboradi, adminlar tekshiradi.
// Bot shu kompyuterda ishlaydi (long polling), tashqi server kerak emas.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TG_API = process.env.TG_API || 'https://api.telegram.org'; // sinov uchun almashtirish mumkin
const MAX_TG_FILE = 20 * 1024 * 1024; // Telegram bot API 20 MB dan katta faylni bermaydi

const TEXT = {
  uz: {
    welcome: (brand) =>
      `${brand}’ga xush kelibsiz! ✈️\n\nKechaning lahzalarini baham ko‘ring: suratingizni shu yerga yuboring — u zaldagi katta ekranda paydo bo‘ladi.\n\nSuratga izoh ham yozishingiz mumkin.`,
    pending: 'Rahmat! Suratingiz qabul qilindi va tez orada zaldagi ekranda paydo bo‘ladi 🙌',
    shown: (n) => `Rahmat! Suratingiz ekranda 🎉\nSiz yuborgan suratlar: ${n} ta`,
    approved: 'Suratingiz zaldagi ekranda ko‘rsatilmoqda! 🎉',
    hint: 'Surat yoki video yuboring — u zaldagi katta ekranda paydo bo‘ladi 📸',
    tooBig: 'Fayl juda katta (20 MB gacha). Qisqaroq video yoki boshqa surat yuboring.',
    failed: 'Kechirasiz, faylni saqlab bo‘lmadi. Qayta urinib ko‘ring.',
    adminOk: 'Siz admin sifatida qo‘shildingiz ✅\nYangi suratlar tekshiruv uchun shu yerga keladi.',
    adminBad: 'Kod noto‘g‘ri.',
    chooseLang: 'Tilni tanlang / Выберите язык',
  },
  ru: {
    welcome: (brand) =>
      `Добро пожаловать в ${brand}! ✈️\n\nДелитесь моментами вечера: отправьте фото сюда — оно сразу появится на большом экране в зале.\n\nК фото можно добавить подпись.`,
    pending: 'Спасибо! Фото получено и скоро появится на экране в зале 🙌',
    shown: (n) => `Спасибо! Ваше фото на экране 🎉\nВы отправили фото: ${n}`,
    approved: 'Ваше фото показывается на экране в зале! 🎉',
    hint: 'Отправьте фото или видео — оно появится на большом экране в зале 📸',
    tooBig: 'Файл слишком большой (до 20 МБ). Отправьте видео покороче или другое фото.',
    failed: 'Извините, не удалось сохранить файл. Попробуйте ещё раз.',
    adminOk: 'Вы добавлены как администратор ✅\nНовые фото будут приходить сюда на проверку.',
    adminBad: 'Неверный код.',
    chooseLang: 'Tilni tanlang / Выберите язык',
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function createBot(ctx) {
  const status = { connected: false, username: '', error: '' };
  let token = '';
  let offset = 0;
  let generation = 0;
  let controller = null;
  const adminMessages = new Map(); // photoId -> [{chat_id, message_id}]

  async function api(method, params, signal) {
    const r = await fetch(`${TG_API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params || {}),
      signal,
    });
    const j = await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
    if (!j.ok) throw Object.assign(new Error(j.description || 'Telegram xatosi'), { tg: j });
    return j.result;
  }

  function setStatus(patch) {
    Object.assign(status, patch);
    ctx.onStatus();
  }

  async function restart() {
    generation++;
    const gen = generation;
    if (controller) controller.abort();
    token = ctx.getConfig().botToken || '';
    status.username = '';
    if (!token) return setStatus({ connected: false, error: '' });
    try {
      const me = await api('getMe');
      await api('deleteWebhook', { drop_pending_updates: false }).catch(() => {});
      await api('setMyCommands', {
        commands: [
          { command: 'start', description: 'Boshlash / Начать' },
          { command: 'lang', description: 'Til / Язык' },
        ],
      }).catch(() => {});
      const cfg = ctx.getConfig();
      cfg.botUsername = me.username;
      ctx.saveConfig();
      setStatus({ connected: true, username: me.username, error: '' });
      console.log(`  Telegram bot ulandi: @${me.username}`);
    } catch (e) {
      const msg = e.tg?.error_code === 401 || e.tg?.error_code === 404 ? 'Token noto‘g‘ri' : 'Telegram bilan aloqa yo‘q: ' + e.message;
      setStatus({ connected: false, error: msg });
      if (!e.tg) setTimeout(() => gen === generation && restart(), 15000);
      return;
    }
    poll(gen);
  }

  async function poll(gen) {
    while (gen === generation) {
      try {
        controller = new AbortController();
        const updates = await api('getUpdates', { offset, timeout: 30, allowed_updates: ['message', 'callback_query'] }, controller.signal);
        if (!status.connected || status.error) setStatus({ connected: true, error: '' });
        for (const u of updates) {
          offset = u.update_id + 1;
          try {
            await handle(u);
          } catch (e) {
            console.error('Bot xatosi:', e.message);
          }
        }
      } catch (e) {
        if (gen !== generation) return;
        const code = e.tg?.error_code;
        if (code === 401) return setStatus({ connected: false, error: 'Token noto‘g‘ri' });
        setStatus({
          connected: false,
          error: code === 409
            ? 'Bu bot boshqa joyda ham ishlayapti. Eski bot dasturini to‘xtating yoki yangi bot yarating.'
            : 'Internet bilan aloqa yo‘q, qayta ulanmoqda…',
        });
        await sleep(5000);
      }
    }
  }

  const isAdmin = (id) => (ctx.getConfig().admins || []).map(String).includes(String(id));

  function langOf(from) {
    const u = ctx.users[from.id];
    if (u?.lang) return u.lang;
    if (/^(ru|uk|be|kk)/.test(from.language_code || '')) return 'ru';
    return ctx.getState().lang === 'ru' ? 'ru' : 'uz';
  }

  function track(from) {
    const now = Date.now();
    const u = ctx.users[from.id] || { id: from.id, first: now, count: 0 };
    u.name = [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Mehmon';
    u.username = from.username || '';
    u.last = now;
    u.count = (u.count || 0) + 1;
    ctx.users[from.id] = u;
    ctx.saveUsers();
    return u;
  }

  const langKeyboard = {
    inline_keyboard: [[
      { text: '🇺🇿 O‘zbekcha', callback_data: 'lang:uz' },
      { text: '🇷🇺 Русский', callback_data: 'lang:ru' },
    ]],
  };

  async function sendWelcome(chatId, lang) {
    const brand = ctx.getState().brand?.name || 'UNO';
    await api('sendMessage', { chat_id: chatId, text: TEXT[lang].welcome(brand) });
  }

  async function download(fileId, fallbackExt) {
    const f = await api('getFile', { file_id: fileId });
    if (f.file_size && f.file_size > MAX_TG_FILE) throw Object.assign(new Error('big'), { big: true });
    const ext = (path.extname(f.file_path || '') || fallbackExt).toLowerCase();
    const r = await fetch(`${TG_API}/file/bot${token}/${f.file_path}`);
    if (!r.ok) throw new Error('Yuklab bo‘lmadi');
    const name = `tg_${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(ctx.guestDir, name), Buffer.from(await r.arrayBuffer()));
    return '/uploads/guests/' + encodeURIComponent(name);
  }

  function decisionKeyboard(photoId) {
    return {
      inline_keyboard: [[
        { text: '✅ Ko‘rsatish', callback_data: `ok:${photoId}` },
        { text: '❌ Rad etish', callback_data: `no:${photoId}` },
      ]],
    };
  }

  async function notifyAdmins(photo, fileId, kind) {
    const who = photo.from.username ? `${photo.from.name} (@${photo.from.username})` : photo.from.name;
    const caption = `📷 Yangi ${kind === 'video' ? 'video' : 'surat'}: ${who}${photo.caption ? `\n💬 ${photo.caption}` : ''}`;
    const sent = [];
    for (const admin of ctx.getConfig().admins || []) {
      try {
        const m = await api(kind === 'video' ? 'sendVideo' : 'sendPhoto', {
          chat_id: admin, [kind === 'video' ? 'video' : 'photo']: fileId, caption, reply_markup: decisionKeyboard(photo.id),
        });
        sent.push({ chat_id: admin, message_id: m.message_id });
      } catch (e) {
        console.error('Adminga yuborib bo‘lmadi:', e.message);
      }
    }
    adminMessages.set(photo.id, sent);
  }

  async function closeAdminMessages(photo) {
    const label = photo.status === 'shown' ? '✅ Ekranda ko‘rsatilmoqda' : '❌ Rad etildi';
    for (const m of adminMessages.get(photo.id) || []) {
      await api('editMessageReplyMarkup', {
        ...m, reply_markup: { inline_keyboard: [[{ text: label, callback_data: 'noop' }]] },
      }).catch(() => {});
    }
    adminMessages.delete(photo.id);
  }

  async function handleMedia(msg, lang) {
    let fileId;
    let kind = 'image';
    let ext = '.jpg';
    let size = 0;
    if (msg.photo) {
      const best = msg.photo[msg.photo.length - 1];
      fileId = best.file_id;
      size = best.file_size || 0;
    } else if (msg.video) {
      fileId = msg.video.file_id;
      size = msg.video.file_size || 0;
      kind = 'video';
      ext = '.mp4';
    } else if (msg.document && /^(image|video)\//.test(msg.document.mime_type || '')) {
      fileId = msg.document.file_id;
      size = msg.document.file_size || 0;
      kind = msg.document.mime_type.startsWith('video') ? 'video' : 'image';
      ext = path.extname(msg.document.file_name || '') || (kind === 'video' ? '.mp4' : '.jpg');
    } else {
      return false;
    }
    const chatId = msg.chat.id;
    if (size > MAX_TG_FILE) {
      await api('sendMessage', { chat_id: chatId, text: TEXT[lang].tooBig });
      return true;
    }
    let url;
    try {
      url = await download(fileId, ext);
    } catch (e) {
      await api('sendMessage', { chat_id: chatId, text: e.big ? TEXT[lang].tooBig : TEXT[lang].failed });
      return true;
    }
    const admin = isAdmin(msg.from.id);
    const moderated = ctx.getConfig().moderation && !admin;
    const photo = ctx.addPhoto({
      url, type: kind,
      from: { id: msg.from.id, name: ctx.users[msg.from.id]?.name || 'Mehmon', username: msg.from.username || '' },
      caption: (msg.caption || '').slice(0, 200),
      status: moderated ? 'pending' : 'shown',
    });
    if (moderated) {
      await api('sendMessage', { chat_id: chatId, text: TEXT[lang].pending });
      await notifyAdmins(photo, fileId, kind);
    } else {
      await api('sendMessage', { chat_id: chatId, text: TEXT[lang].shown(ctx.countUserPhotos(msg.from.id)) });
    }
    return true;
  }

  async function handle(u) {
    if (u.callback_query) {
      const q = u.callback_query;
      const [action, arg] = String(q.data || '').split(':');
      if (action === 'lang') {
        track(q.from);
        ctx.users[q.from.id].lang = arg === 'ru' ? 'ru' : 'uz';
        ctx.saveUsers();
        await api('answerCallbackQuery', { callback_query_id: q.id });
        await sendWelcome(q.message.chat.id, ctx.users[q.from.id].lang);
        return;
      }
      if ((action === 'ok' || action === 'no') && isAdmin(q.from.id)) {
        const photo = ctx.setPhotoStatus(arg, action === 'ok' ? 'shown' : 'hidden');
        await api('answerCallbackQuery', {
          callback_query_id: q.id, text: photo ? (action === 'ok' ? 'Ekranga chiqarildi' : 'Rad etildi') : 'Surat topilmadi',
        });
        if (photo) {
          if (!adminMessages.has(photo.id)) adminMessages.set(photo.id, [{ chat_id: q.message.chat.id, message_id: q.message.message_id }]);
          await notifyGuestDecision(photo);
        }
        return;
      }
      await api('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
      return;
    }

    const msg = u.message;
    if (!msg || !msg.from || msg.chat.type !== 'private') return;
    track(msg.from);
    const lang = langOf(msg.from);
    const text = (msg.text || '').trim();

    if (text.startsWith('/start')) {
      if (!ctx.users[msg.from.id].lang) {
        await api('sendMessage', { chat_id: msg.chat.id, text: TEXT.uz.chooseLang, reply_markup: langKeyboard });
      } else {
        await sendWelcome(msg.chat.id, lang);
      }
      return;
    }
    if (text.startsWith('/lang')) {
      await api('sendMessage', { chat_id: msg.chat.id, text: TEXT.uz.chooseLang, reply_markup: langKeyboard });
      return;
    }
    if (text.startsWith('/admin')) {
      const code = text.split(/\s+/)[1] || '';
      const cfg = ctx.getConfig();
      if (code && code === cfg.adminCode) {
        cfg.admins = [...new Set([...(cfg.admins || []).map(String), String(msg.from.id)])];
        ctx.saveConfig();
        await api('sendMessage', { chat_id: msg.chat.id, text: TEXT[lang].adminOk });
      } else {
        await api('sendMessage', { chat_id: msg.chat.id, text: TEXT[lang].adminBad });
      }
      return;
    }
    if (await handleMedia(msg, lang)) return;
    await api('sendMessage', { chat_id: msg.chat.id, text: TEXT[lang].hint });
  }

  async function notifyGuestDecision(photo) {
    if (!token) return;
    await closeAdminMessages(photo);
    if (photo.status === 'shown' && photo.from?.id) {
      const lang = ctx.users[photo.from.id]?.lang || 'uz';
      await api('sendMessage', { chat_id: photo.from.id, text: TEXT[lang].approved }).catch(() => {});
    }
  }

  return {
    status,
    restart,
    notifyGuestDecision: (p) => notifyGuestDecision(p).catch(() => {}),
  };
}

module.exports = { createBot };
