# UNO Monitor

Zaldagi katta ekranni **iPhone** (yoki kompyuter) orqali boshqarish va mehmonlar **Telegram bot** orqali surat yuborishi uchun dastur. Hammasi zaldagi kompyuterda ishlaydi, tashqi server yoki obuna kerak emas.

**Pult bo'limlari:**

| Bo'lim | Nima qiladi |
|---|---|
| 📺 **Ekran** | Ekranda nima turishini tanlash: Logotip, Bot QR kodi, Mehmonlar suratlari, Yozuv, Tug'ilgan kun, Video, Qora ekran. Ekran tili (o'zbekcha/ruscha), logotip foni (qora / rasm / video / YouTube), qoraytirish, pulsatsiya, ekran proporsiyasi |
| 🪩 **Raqs** | Logotip va yozuv musiqa zarbiga mos tebranadi: BPM, TAP, zarbni tekislash, kuchi, fon chaqnashi |
| 📝 **Yozuv** | Katta yozuv: shrift, rang, gradiyent, fon, saqlangan shablonlar |
| 🖼️ **Suratlar** | Mehmonlar botga yuborgan suratlar/videolar: tekshiruv (moderatsiya), ko'rsatish/yashirish, izoh, ko'rinish (4:5 ramka, to'liq, xira fonda) |
| 🎂 **Tavallud** | Tug'ilgan kun tabrigi: 3 ta shablon (Konfetti, Oltin kecha, Sharlar), 8 tagacha surat, ism, tabrik, Instagram/Telegram |
| 👤 **Foydalanuvchilar** | Botdan foydalangan mehmonlar statistikasi |
| ⚙️ **Sozlamalar** | Telegram bot tokeni, adminlar, brend va logotip, parol, iPhone QR |

## 1. O'rnatish (bir marta)

1. [nodejs.org](https://nodejs.org) saytidan **Node.js LTS** versiyasini yuklab o'rnating.
2. Ushbu repozitoriyani yuklab oling: GitHub'da **Code → Download ZIP**, keyin arxivdan chiqaring.

## 2. Monitorni "Kengaytirish" rejimiga o'tkazish

Hozir monitor kompyuter ekranini **takrorlaydi** (dublikat). Bu rejimda monitorda faqat kompyuter ekranidagi narsa ko'rinadi. Monitorda alohida narsa ko'rsatish uchun:

- Klaviaturada **Win + P** ni bosing va **"Kengaytirish" (Extend)** ni tanlang.

Shunda kompyuterda bemalol ishlaysiz, monitorda esa faqat UNO Monitor ekrani turadi.

> Takrorlash rejimida qolsangiz ham dastur ishlaydi, faqat monitorda kompyuter ekranining o'zi ko'rinadi.

## 3. Ishga tushirish

1. **`start.bat`** faylini ikki marta bosing. Server ishga tushadi va brauzerda boshqaruv paneli ochiladi. Bu qora oynani yopmang.
2. **`ekran.bat`** faylini ikki marta bosing. Monitor ekrani ikkinchi monitorda to'liq ekran holatida ochiladi.
   - Ekran asosiy monitorda ochilib qolsa, `ekran.bat` faylini Bloknot (Notepad) bilan oching va `set X=1920` qatoridagi sonni asosiy monitoringiz kengligiga moslang.
   - Qo'lda ochish ham mumkin: brauzerda `http://localhost:8080/display` ni oching, oynani monitorga suring va **F11** ni bosing.
3. Kiosk rejimidan chiqish uchun: **Alt + F4**.

## 4. iPhone orqali boshqarish

1. iPhone kompyuter bilan **bir xil Wi‑Fi** tarmoqqa ulangan bo'lsin.
2. Kompyuterdagi boshqaruv panelining pastida **QR-kod** chiqadi. iPhone **Kamera** ilovasini unga tuting va chiqqan havolani bosing. Yoki panelda ko'rsatilgan manzilni (masalan `http://192.168.1.25:8080/control`) Safari'ga qo'lda yozing.
3. Safari'da **Ulashish (□↑) → "Bosh ekranga qo'shish"** ni bosing. Shunda "UNO Monitor" ikonkasi paydo bo'ladi va panel ilova kabi ochiladi.

iPhone'dan **Rasm va videolar** bo'limiga bosib, galereyadan rasm yoki video tanlab yuklasa bo'ladi.

**iPhone panelni ochmasa:**
- Birinchi ishga tushirishda Windows **Firewall** ruxsat so'raydi: **"Xususiy tarmoqlar" (Private networks)** uchun ruxsat bering.
- Windows'da Wi‑Fi tarmog'i **"Xususiy" (Private)** turida bo'lsin: Sozlamalar → Tarmoq va Internet → Wi‑Fi → tarmoq nomi → "Xususiy tarmoq".
- Ba'zi mehmonlar uchun Wi‑Fi'lar (Guest) qurilmalarni bir-biridan ajratib qo'yadi. Bunday holda asosiy Wi‑Fi'ga ulaning.
- Wi‑Fi router kompyuterga har safar yangi manzil berishi mumkin. Bunda QR-kodni qaytadan skaner qiling yoki routerda kompyuter uchun doimiy IP manzil belgilang.

## 5. Parol (admin panel himoyasi)

Boshqaruv paneli parol bilan himoyalangan. Monitor ekrani (`/display`) parolsiz ochiladi, chunki u faqat ko'rsatadi, boshqara olmaydi.

- **Birinchi ishga tushirish:** panelni **kompyuterning o'zida** oching (`start.bat` uni avtomatik ochadi) va parol o'ylab toping. Xavfsizlik uchun parolni faqat kompyuterning o'zida o'rnatish mumkin, telefondan emas.
- **iPhone'da:** bosh ekrandagi "UNO Monitor" ilovasini ochib, parolni bir marta kiriting. Ilova uni 1 yil eslab qoladi.
- **Parolni o'zgartirish:** panelning **"Xavfsizlik"** bo'limida. Parol o'zgartirilganda boshqa barcha qurilmalar avtomatik chiqarib yuboriladi.
- **Kirgan qurilmalar:** "Xavfsizlik" bo'limida ro'yxati ko'rinadi. **"Boshqa qurilmalarni chiqarish"** tugmasi bilan hammasini chiqarib yuborish mumkin.
- Ketma-ket 5 marta noto'g'ri parol kiritilsa, o'sha qurilmadan 1 daqiqa davomida kirib bo'lmaydi.
- **Parolni unutsangiz:** serverni (qora oynani) yoping, **`parolni-tiklash.bat`** ni ishga tushiring, keyin `start.bat` orqali kompyuterda yangi parol o'rnating.

Parol `config.json` faylida ochiq matn ko'rinishida emas, shifrlangan (scrypt) holda saqlanadi.

## 6. Telegram bot (mehmonlar surat yuborishi uchun)

1. Telegram'da **@BotFather** ni oching, `/newbot` yuboring, bot nomi va manzilini (`...bot` bilan tugaydi) yozing.
2. BotFather bergan **tokenni** pultning **⚙️ Sozlamalar → Telegram bot** bo'limiga qo'yib, **Saqlash** ni bosing.
3. Ekranda **"Bot QR kodi"** ni tanlang — mehmonlar QR-kodni skaner qilib, botga surat yuboradi.
4. **Adminlar:** botga Sozlamalarda ko'rsatilgan `/admin 123456` buyrug'ini yuboring. Shunda yangi suratlar tekshiruv uchun botga ham keladi va u yerdan "Ko'rsatish"/"Rad etish" mumkin.

- Eski botingizning tokenini ishlatmang: u boshqa xizmatda ishlayotgan bo'lsa, ikkalasi ham to'xtab qoladi. **Yangi bot yarating.**
- Bot shu kompyuterda ishlaydi: kompyuter yoqiq, `start.bat` ochiq va internet bo'lishi kerak.
- Telegram 20 MB dan katta fayllarni botlarga bermaydi — mehmon qisqaroq video yuborishi kerak.

## Foydali eslatmalar

- Yuklangan rasm va videolar `uploads/` papkasida, mehmonlar suratlari `uploads/guests/` da, ro'yxatlar `data/` papkasida saqlanadi. Ekran holati `state.json` da saqlanadi, shuning uchun kompyuter qayta yoqilganda ham ekran o'sha narsani ko'rsatadi.
- Video ovozli bo'lishi uchun "Ovozsiz" belgisini olib tashlang. Brauzer ovozni bloklasa, `ekran.bat` orqali ochilgan ekranda bu muammo bo'lmaydi.
- Portni o'zgartirish: `set PORT=9000 && node server.js`.

## Kompyuter yoqilganda avtomatik ishga tushirish (ixtiyoriy)

1. **Win + R** ni bosib, `shell:startup` deb yozing va Enter bosing.
2. Ochilgan papkaga `start.bat` va `ekran.bat` fayllarining **yorliqlarini** (Shortcut) qo'ying.
