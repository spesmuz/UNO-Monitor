# UNO Monitor

Zaldagi katta ekranni **iPhone** (yoki kompyuter) orqali boshqarish va mehmonlar **QR-kod** orqali o'z suratlarini ekranga yuborishi uchun dastur. Hammasi zaldagi kompyuterda ishlaydi, tashqi server yoki obuna kerak emas.

**Pult bo'limlari:**

| Bo'lim | Nima qiladi |
|---|---|
| 📺 **Ekran** | Ekranda nima turishini tanlash: Logotip, Surat QR kodi, Mehmonlar suratlari, Yozuv, Tug'ilgan kun, Video, Qora ekran. Ekran tili (o'zbekcha/ruscha), logotip foni (qora / rasm / video / YouTube), qoraytirish, pulsatsiya, ekran proporsiyasi |
| 🪩 **Raqs** | Logotip va yozuv musiqa zarbiga mos tebranadi: BPM, TAP, zarbni tekislash, kuchi, fon chaqnashi |
| 📝 **Yozuv** | Katta yozuv: shrift, rang, gradiyent, fon, saqlangan shablonlar |
| 🖼️ **Suratlar** | Mehmonlar QR orqali yuklagan suratlar/videolar: tekshiruv (moderatsiya), ko'rsatish/yashirish, izoh, ko'rinish (4:5 ramka, to'liq, xira fonda) |
| 🎂 **Tavallud** | Tug'ilgan kun tabrigi: 3 ta shablon (Konfetti, Oltin kecha, Sharlar), 8 tagacha surat, ism, tabrik, Instagram/Telegram |
| 👤 **Mehmonlar** | Surat yuklash sahifasini ochgan mehmonlar statistikasi |
| ⚙️ **Sozlamalar** | Mehmonlar sahifasi va Wi‑Fi, brend va logotip, parol, iPhone QR |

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

## 6. Mehmonlar surat yuborishi (QR-kod orqali)

1. **📺 Ekran** bo'limida **"Surat QR kodi"** ni tanlang. Ekranda QR-kod chiqadi.
2. Mehmon telefon kamerasini QR-kodga tutadi va ochilgan sahifadan suratini yuklaydi. Hech narsa o'rnatish yoki Wi‑Fi'ga ulanish shart emas: **mobil internet orqali ham ishlaydi**.
3. Surat pultdagi **🖼️ Suratlar → Tekshiruvni kutmoqda** bo'limiga tushadi (tabda qizil son chiqadi).
4. **✅ Ko'rsatish** ni bossangiz, surat ekranda chiqadi. Mehmon o'z sahifasida "Ekranda" yozuvini ko'radi.

**Mobil internet orqali ishlashi (⚙️ → Mehmonlar sahifasi → "Mobil internet orqali ham"):**
- Dastur Cloudflare'ning bepul tunnel xizmati orqali `https://....trycloudflare.com` manzilini oladi. Birinchi ishga tushirishda Cloudflare dasturi (~40 MB) avtomatik yuklab olinadi va `bin/` papkasiga saqlanadi.
- Internetdan **faqat surat yuklash sahifasi** ochiladi. Pult, ekran va sozlamalar internetdan yopiq.
- Manzil har safar dastur qayta ishga tushganda o'zgaradi, ekrandagi QR-kod esa o'zi yangilanadi. QR-kodni qog'ozga chop etmang, faqat ekranda ko'rsating.
- Kompyuterda internet bo'lishi kerak. Internet uzilsa, dastur Wi‑Fi rejimiga o'tadi. Wi‑Fi nomi va paroli yozilgan bo'lsa, ekranda Wi‑Fi QR-kodi chiqadi.
- Bitta fayl hajmi 95 MB gacha.

## 7. Pultga istalgan joydan kirish (iPhone ilovasi, QR-kodsiz)

Pult doimiy manzil oladi (masalan `https://uno-pult.ngrok-free.app/control`) va iPhone'dan Wi‑Fi'siz, mobil internet orqali ham ochiladi. Bepul **ngrok** xizmati ishlatiladi, domen kerak emas.

1. **ngrok.com** saytiga kiring va **Sign up** (Google akkaunti bilan) orqali bepul ro'yxatdan o'ting.
2. Chap menyudan **Your Authtoken** ni oching va tokenni nusxalang.
3. Chap menyudan **Domains** ni oching (kerak bo'lsa **New Domain**) va bepul manzilni nusxalang.
4. Pultda **⚙️ → 🌍 Pultga istalgan joydan kirish** bo'limiga token va manzilni qo'yib, **Saqlash** ni bosing.
5. Chiqqan QR-kodni iPhone'da bir marta skaner qiling. ngrok ogohlantirish sahifasida **Visit Site** ni bosing, parol bilan kiring va **Ulashish → «На экран «Домой»»** ni tanlang.

Shundan keyin telefondagi **UNO pulti** ikonkasi istalgan joyda ishlaydi.

- Pult internetdan ochiq bo'lgani uchun parol **kamida 8 belgi** bo'lsin.
- Mehmonlar sahifasi bu manzil orqali emas, Cloudflare orqali ishlayveradi (ngrok ogohlantirish sahifasi mehmonlarga ko'rinmasligi uchun).
- Bitta bepul ngrok hisobini bir vaqtning o'zida faqat bitta kompyuterda ishlatish mumkin.

## 8. Jonli efir (telefon kamerasidan ekranga)

1. Pultda **Ekran → Jonli efir** tugmasini bosing. Telefonda kamera sahifasi ochiladi (birinchi marta kameraga ruxsat bering).
2. Qizil **Efirni boshlash** tugmasini bosing — zaldagi ekran o'zi jonli videoga o'tadi, burchakda "JONLI EFIR" belgisi chiqadi.
3. Yuqori o'ngdagi tugma bilan orqa/old kamerani almashtirish, pastdagi mikrofon bilan ovozni yoqish mumkin.
4. **To'xtatish** bosilsa, ekran oldingi sahifaga qaytadi.

- iPhone kamerani faqat xavfsiz (https) sahifaga beradi, shuning uchun kamera sahifasi Cloudflare tunneli orqali maxfiy kalit bilan ochiladi. **Suratlar → QR va ulanish → "Mobil internet orqali ham"** yoqilgan bo'lishi kerak (yoki pult ngrok manzili orqali ochilgan bo'lsin).
- Video telefondan kompyuterga to'g'ridan-to'g'ri boradi: telefon va kompyuter **bir xil Wi‑Fi**'da bo'lsa, eng yaxshi ishlaydi.
- Ovozli efir uchun ekranni `ekran.bat` orqali oching (brauzer ovozni avtomatik bloklamasligi uchun).

## 9. Bir marta o'rnatish va avtomatik yangilanish

**Bir marta o'rnatish:** papkadagi **`ornatish.bat`** ni ishga tushiring. Shundan keyin kompyuter yoqilganda:
- dastur o'zi ishga tushadi (qora oyna pastga yig'ilgan holda);
- **zaldagi ekran ikkinchi monitorda** to'liq ekranda ochiladi (ikkinchi monitor ulangan va **Win + P → «Расширить»** tanlangan bo'lsa);
- **pult asosiy ekranda** alohida oynada ochiladi.

Oynalar Google Chrome'da (bo'lmasa Edge'da) ochiladi. Bekor qilish: `ornatishni-bekor-qilish.bat`.

**Avtomatik yangilanish:** dastur har 30 daqiqada GitHub'da yangi versiya bor-yo'qligini tekshiradi va bo'lsa o'zi o'rnatib, qayta ishga tushadi. Zaldagi ekran va pult yangi versiyaga o'zi o'tadi. Jonli efir paytida yangilanmaydi.
Pultda **⚙️ Sozlamalar → Dastur yangilanishi** bo'limida avtomatik yangilashni o'chirish yoki darhol tekshirish mumkin.
Parol, sozlamalar, suratlar va `start.bat` tegilmaydi.

- Repo yopiq (private) bo'lsa, bir marta GitHub token kiritiladi (Sozlamalarda yo'riqnoma bor).

**`ekran.bat`** ikkinchi monitor bor-yo'qligini o'zi aniqlaydi: bo'lsa ekranni o'sha monitorda, bo'lmasa shu monitorda ochadi.

## 10. Viktorina (o'yin)

Pultda **O'yin** bo'limi: savollarni yozasiz (har biriga 4 ta javob, to'g'risini ● bilan belgilaysiz, vaqt 10–45 soniya).
1. **O'yinni ochish** — ekranda QR-kod chiqadi, mehmonlar skaner qilib ismini yozadi.
2. **Boshlash** — savol ekranda, mehmonlar telefondagi rangli tugmalardan javob beradi. Tez va to'g'ri javob ko'proq ball beradi (500–1000).
3. Vaqt tugasa yoki hamma javob bersa, to'g'ri javob o'zi ko'rsatiladi. **Keyingi savol**, **Reyting**, oxirida **G'oliblar** (shohsupa va konfetti).
4. **O'yinni yopish** — ekran oldingi sahifaga qaytadi.

## Foydali eslatmalar

- Yuklangan rasm va videolar `uploads/` papkasida, mehmonlar suratlari `uploads/guests/` da, ro'yxatlar `data/` papkasida saqlanadi. Ekran holati `state.json` da saqlanadi, shuning uchun kompyuter qayta yoqilganda ham ekran o'sha narsani ko'rsatadi.
- Video ovozli bo'lishi uchun "Ovozsiz" belgisini olib tashlang. Brauzer ovozni bloklasa, `ekran.bat` orqali ochilgan ekranda bu muammo bo'lmaydi.
- Portni o'zgartirish: `set PORT=9000 && node server.js`.

## Kompyuter yoqilganda avtomatik ishga tushirish (ixtiyoriy)

1. **Win + R** ni bosib, `shell:startup` deb yozing va Enter bosing.
2. Ochilgan papkaga `start.bat` va `ekran.bat` fayllarining **yorliqlarini** (Shortcut) qo'ying.
