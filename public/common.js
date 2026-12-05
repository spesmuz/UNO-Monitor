// Ekran (display) va boshqaruv paneli uchun umumiy narsalar
'use strict';

const UNO = {
  FONTS: [
    { name: 'Cormorant Garamond', label: 'Cormorant Garamond ★ UNO' },
    { name: 'Playfair Display', label: 'Playfair Display' },
    { name: 'Marck Script', label: 'Marck Script (qo‘lyozma)' },
    { name: 'Great Vibes', label: 'Great Vibes (faqat lotin)' },
    { name: 'Lobster', label: 'Lobster' },
    { name: 'Montserrat', label: 'Montserrat' },
    { name: 'Comfortaa', label: 'Comfortaa' },
  ],
  FONT_LINK:
    'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Playfair+Display:wght@600;800' +
    '&family=Marck+Script&family=Great+Vibes&family=Lobster&family=Montserrat:wght@500;700;800&family=Comfortaa:wght@600;700&display=swap',

  COLORS: ['#f3e3b5', '#e2c98a', '#b08d4f', '#ffffff', '#f6efe0', '#f5c96a', '#ff8a1f', '#e64545', '#ff6fae', '#a77bff', '#4fc3f7', '#7bd88f'],

  BIRTHDAY_TEMPLATES: [
    { id: 'video', label: 'Tabrik videosi ★' },
    { id: 'confetti', label: 'Konfetti' },
    { id: 'gold', label: 'Oltin kecha' },
    { id: 'balloons', label: 'Sharlar' },
  ],
  BIRTHDAY_TITLES: ['Happy Birthday', 'Tug‘ilgan kuningiz muborak!', 'С днём рождения!'],

  // Ekrandagi doimiy yozuvlar
  T: {
    uz: {
      sendPhoto: 'Suratingizni yuboring',
      sendPhotoSub: 'Telefon kamerasini QR-kodga tuting va suratingizni yuklang — u shu ekranda paydo bo‘ladi',
      sendPhotoSub2: 'Telefon kamerasini QR-kodlarga navbat bilan tuting — surat shu ekranda paydo bo‘ladi',
      wifiStep: 'Wi‑Fi’ga ulaning',
      uploadStep: 'Suratni yuklang',
      noPhotos: 'Hozircha suratlar yo‘q — birinchi bo‘ling!',
      scan: 'Surat yuborish',
    },
    ru: {
      sendPhoto: 'Отправьте своё фото',
      sendPhotoSub: 'Наведите камеру телефона на QR-код и загрузите фото — оно появится на этом экране',
      sendPhotoSub2: 'Наведите камеру телефона на QR-коды по очереди — фото появится на этом экране',
      wifiStep: 'Подключитесь к Wi‑Fi',
      uploadStep: 'Загрузите фото',
      noPhotos: 'Пока фото нет — будьте первым!',
      scan: 'Отправить фото',
    },
  },

  youtubeId(url) {
    const m = String(url || '').match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
    return m ? m[1] : '';
  },

  isVideo(src) {
    return /\.(mp4|webm|mov|mkv)$/i.test(decodeURIComponent(String(src || '')));
  },

  // Pulsatsiya tezligi 0..10 -> animatsiya davomiyligi (0 = o'chiq)
  pulseDuration(speed) {
    speed = Number(speed) || 0;
    return speed <= 0 ? 0 : (4.2 - speed * 0.36).toFixed(2) + 's';
  },
};

if (typeof window !== 'undefined') window.UNO = UNO;
