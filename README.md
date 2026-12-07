# ICPC Hub

منصة تدريب وإدارة مسابقات ICPC — مشروع التقديم لهاكاثون **JudgeCraft 2026** (مجتمع BATU ICPC، 16–20 ديسمبر 2026).

الفكرة: منصة واحدة بتمشي مع المتسابق من أول تدريب لحد ما ينافس، والبيانات بتنتقل بين المراحل بدل ما كل مرحلة تبدأ من الصفر.

## حالة المستودع

| المرحلة | الحالة | المكان |
| --- | --- | --- |
| ١ — الفرونت إند | ✅ 6 صفحات عربي RTL | `src/` |
| ٢ — قاعدة البيانات والباك إند | ✅ migrations + RLS + API | `supabase/` · `server/` |
| ٣ — الأمان | ✅ sandbox + rate limiting + كشف تشابه | `judge/` · `server/src/judge` · `server/src/similarity` |
| ٤ — الذكاء الاصطناعي (hints/مراجعة) | ⏳ لسه | — |
| ٥ — المحاكاة الحية و Realtime | ⏳ لسه (الـ scoreboard endpoint جاهز) | `server/src/routes/contests.js` |
| ٦ — اختبار شامل + ديمو | ⏳ لسه | `server/scripts/pentest.mjs` جاهز |

**اللي مش موجود:** مفيش نشر ولا مشروع Supabase متصل. كل حاجة مكتوبة وجاهزة
للتشغيل ومختبرة محليًا.

## الهيكل

```
icpc-hub/
├── src/                  # الفرونت إند (React 18 + Vite + CodeMirror)
├── supabase/
│   ├── migrations/       # 0001 المخطط · 0002 الصلاحيات و RLS
│   ├── seed/             # مسألة تجريبية للتطوير
│   └── tests/            # 38 اختبار RLS على Postgres حقيقي
├── server/               # الـ API (Node + Express + Supabase)
│   ├── src/routes/       # auth · problems · submissions · contests · teams · reviews
│   ├── src/judge/        # التصحيح: Docker (أساسي) + Piston (fallback)
│   ├── src/similarity/   # كشف التشابه (بصمات نصية + هيكلية)
│   ├── scripts/          # تقرير التشابه · استيراد بنك المسائل · pen-test
│   └── test/             # 33 اختبار
├── judge/                # خدمة التصحيح على الـ VPS (Docker sandbox)
└── docs/
    ├── backend.md        # شرح الـ API والتشغيل والحدود المعروفة
    └── security.md       # كل بند في دليل الأمان → مكانه في الكود
```

## التشغيل

### الفرونت إند

```bash
npm install
npm run dev      # http://localhost:5199
npm run build
```

بيانات تجريبية في `src/data/mock.js` — لسه مش مربوطة بالـ API.

### قاعدة البيانات

```bash
cd supabase/tests && npm install && npm test    # 38/38
```

على مشروع Supabase حقيقي: `supabase db push` (التفاصيل في `supabase/README.md`).

### الـ API

```bash
cd server
cp .env.example .env      # SUPABASE_URL + ANON_KEY + SERVICE_ROLE_KEY
npm install
npm run dev               # http://localhost:8787
npm test                  # 33/33
```

### محرك التصحيح على الـ VPS

خطوة بخطوة في **`judge/README.md`** — من `ssh` لحد `smoke-test.sh`.
بدون الـ VPS، الـ API بيصحح على Piston العام تلقائيًا.

## الصفحات

| الصفحة | المسار | اللي فيها |
| --- | --- | --- |
| تسجيل الدخول / التسجيل | `/login` | اختيار نوع الحساب (طالب / مدرب)، تبويب إنشاء حساب |
| بنك المسائل | `/problems` | 20 مسألة، فلترة بالموضوع والمستوى، بحث، نسبة الحل |
| حل المسألة | `/problem/:id` | بيان المسألة + محرر CodeMirror + نتيجة التسليم + تلميحات متدرجة |
| لوحة المدرب | `/coach` | أداء أعضاء الفريق، خريطة إتقان المواضيع، تنبيهات |
| المحاكاة الحية | `/contest` | تايمر حقيقي، scoreboard بنمط ICPC، آخر التسليمات |
| الملف الشخصي | `/profile` | التقدم حسب الموضوع، نشاط التدريب، الإنجازات |

## التقنيات

- **الواجهة:** React 18 + Vite 5 + React Router 6 + CodeMirror 6، CSS خالص بمتغيرات هوية بصرية، خطوط مستضافة محليًا
- **الباك إند:** Node 20 + Express 4 + helmet + express-rate-limit + zod
- **قاعدة البيانات:** Supabase (Postgres + Auth)، RLS على كل جدول
- **التصحيح:** Docker (عزل كامل) مع Piston كـ fallback
- **كشف التشابه:** بصمات k-gram (Winnowing) نصية + هيكلية، بدون أي خدمة خارجية

## الهوية البصرية

| العنصر | القيمة |
| --- | --- |
| الخلفية | `#0B0F14` |
| السطح | `#141B22` |
| اللون الأساسي | `#22D3AE` |
| اللون الثانوي | `#6C5CE7` |
| النص | `#F4F7FA` |

الشعار في `src/components/Logo.jsx`: عقدة في النص وأربع أطراف حواليها (فكرة الـ hub-and-spoke).

## الأمان

الملخص: `docs/security.md` بيحوّل كل بند في دليل الأمان لمكان في الكود + طريقة
التأكد منه. أهم 5 حاجات:

1. كل كود طالب بيتنفذ في حاوية معزولة (`--network none`, `--read-only`,
   `--cap-drop ALL`, مستخدم غير root) وبتتشال بعد كل تسليم.
2. RLS على 13 جدول — منها إن التستات المخفية مش بتظهر حتى للمدرب.
3. `submissions` مالهاش صلاحية كتابة للعميل خالص: النتيجة بتتحدد في السيرفر.
4. حد 10 تسليمات/دقيقة، وقفل دخول بعد 5 محاولات فاشلة.
5. كشف تشابه تلقائي بعد كل تسليم مقبول، بنتيجة للمراجعة البشرية.

## المراحل الجاية

1. ✅ الفرونت إند
2. ✅ قاعدة البيانات والباك إند + RLS
3. ✅ الأمان: sandbox، rate limiting، كشف التشابه
4. الذكاء الاصطناعي: hints تدريجية ومراجعة كود (الـ AI calls من السيرفر بس)
5. المحاكاة الحية: ربط الصفحة بالـ scoreboard + Realtime
6. اختبار شامل + فيديو الديمو + تسليم
