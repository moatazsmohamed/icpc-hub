<img src="public/brand/icpc-hub-logo.png" alt="ICPC Hub" width="220" />

# ICPC Hub

منصة تدريب وإدارة مسابقات ICPC — مشروع التقديم لهاكاثون **JudgeCraft 2026** (مجتمع BATU ICPC، 16–20 ديسمبر 2026).

الفكرة: منصة واحدة بتمشي مع المتسابق من أول تدريب لحد ما ينافس، والبيانات بتنتقل بين المراحل بدل ما كل مرحلة تبدأ من الصفر.

## حالة المستودع

| المرحلة | الحالة | المكان |
| --- | --- | --- |
| ١ — الفرونت إند | ✅ 6 صفحات عربي RTL | `src/` |
| ٢ — قاعدة البيانات والباك إند | ✅ migrations + RLS + API | `supabase/` · `server/` |
| ٣ — الأمان | ✅ sandbox + rate limiting + كشف تشابه | `judge/` · `server/src/judge` · `server/src/similarity` |
| ٤ — الذكاء الاصطناعي (hints/مراجعة) | ✅ تلميحات مؤلفة + مراجعة ساكنة مقفولة افتراضيًا | `server/src/lib/scoring.js` · `server/src/lib/codereview.js` |
| ٥ — المحاكاة الحية + ربط الواجهة | ✅ تايمر وscoreboard وتغذية من الداتا الحقيقية | `src/lib/` · `server/src/routes/contestFeed.js` |
| ٦ — اختبار شامل + ديمو | ⏳ لسه | `server/scripts/pentest.mjs` جاهز |
| ٧ — بنك المسائل | ✅ 237 مسألة منشورة · 1624 اختبار · 710 تلميح | `tools/bank/` |
| ٨ — الصفحة الرئيسية العامة | ✅ صفحة منتج عربي RTL بأرقام حقيقية من `/api/stats` | `src/pages/Landing.jsx` |

**النشر:** الـ API على `https://icpc-hub-api.vercel.app`، والواجهة على
`https://icpc-hub.vercel.app`، ومشروع Supabase متصل بالاتنين.

**اللي مش شغال على النشرة العامة:** التصحيح التلقائي (`JUDGE_BACKEND=none`)
لحد ما سيرفر الهاكاثون يبقى جاهز، فالصفحة الرئيسية بتقول ده صريح في قسم الأرقام.

## الهيكل

```
icpc-hub/
├── src/                  # الفرونت إند (React 18 + Vite + CodeMirror)
│   ├── lib/              # عميل الـ API + المحوّلات + الجلسة + وضع الديمو
│   ├── pages/            # الصفحات الستة + landing
│   └── data/mock.js      # بيانات احتياطية بس (fallback)
├── supabase/
│   ├── migrations/       # 0001 المخطط · 0002 الصلاحيات و RLS · 0003 hint_level
│   ├── seed/             # مسألة تجريبية + مسابقة ديمو شغالة
│   └── tests/            # 38 اختبار RLS على Postgres حقيقي
├── content/              # بنك المسائل بعد الدمج (20 مسألة · 256 تست · 60 تلميح)
├── server/               # الـ API (Node + Express + Supabase)
│   ├── src/routes/       # auth · problems · submissions · contests · teams · reviews
│   │                     # + features · leaderboard · contestFeed
│   ├── src/judge/        # التصحيح: Docker (أساسي) + Piston (fallback)
│   ├── src/similarity/   # كشف التشابه (بصمات نصية + هيكلية)
│   ├── src/lib/          # النقاط والترتيب ولوحة الفريق والمراجعة
│   ├── scripts/          # تقرير التشابه · دمج/استيراد بنك المسائل · pen-test
│   └── test/             # 61 اختبار
├── judge/                # خدمة التصحيح على الـ VPS (Docker sandbox)
└── docs/
    ├── backend.md        # شرح الـ API والتشغيل والحدود المعروفة
    ├── frontend.md       # ربط الواجهة بالـ API ووضع الديمو
    └── security.md       # كل بند في دليل الأمان → مكانه في الكود
```

## التشغيل

### الفرونت إند

```bash
cp .env.example .env      # VITE_API_URL=http://localhost:8787
npm install
npm run dev      # http://localhost:5199
npm run build
npm test         # اختبارات المحوّلات
```

الصفحات بتقرا من الـ API لو شغال. لو مش شغال (أو الشبكة وقعت)، كل صفحة بترجع
للبيانات الاحتياطية في `src/data/mock.js` والشريط العلوي بيكتب **«وضع الديمو»** —
يعني الديمو عمره ما بيقع. التفاصيل في **`docs/frontend.md`**.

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
npm test                  # 61/61
```

### محرك التصحيح على الـ VPS

خطوة بخطوة في **`judge/README.md`** — من `ssh` لحد `smoke-test.sh`.
من غير الـ VPS، التصحيح بيرجع خطأ واضح: Piston مقفول افتراضيًا (`JUDGE_FALLBACK_TO_PISTON=0`)، ومفيش أي كود طالب بيطلع لخدمة برّه.

## الصفحات

| الصفحة | المسار | اللي فيها |
| --- | --- | --- |
| الصفحة الرئيسية | `/` | عنوان المنصة، الوحدات الأربع، أرقام المنصة، وزر الدخول |
| تسجيل الدخول / التسجيل | `/login` | اختيار نوع الحساب (طالب / مدرب)، تبويب إنشاء حساب، ودخول بوضع الديمو |
| بنك المسائل | `/problems` | 20 مسألة، فلترة بالموضوع والمستوى، بحث، نسبة الحل |
| حل المسألة | `/problem/:slug` | بيان المسألة + محرر CodeMirror + تصحيح حقيقي + تلميحات متدرجة بخصم |
| لوحة المدرب | `/coach` | أداء أعضاء الفريق، خريطة إتقان المواضيع، تنبيهات |
| المحاكاة الحية | `/contest` | تايمر حقيقي، scoreboard بنمط ICPC، آخر التسليمات |
| الملف الشخصي | `/profile` | التقدم حسب الموضوع، نشاط التدريب، الإنجازات |

## التقنيات

- **الواجهة:** React 18 + Vite 5 + React Router 6 + CodeMirror 6، CSS خالص بمتغيرات هوية بصرية، خطوط مستضافة محليًا
- **الباك إند:** Node 20 + Express 4 + helmet + express-rate-limit + zod
- **قاعدة البيانات:** Supabase (Postgres + Auth)، RLS على كل جدول
- **التصحيح:** Docker (حاوية بمستخدم غير root، cap-drop ALL) — وPiston fallback مقفول افتراضيًا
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
4. ✅ التلميحات التدريجية (بيانات مؤلفة، الخصم في السيرفر) + مراجعة كود ساكنة مقفولة افتراضيًا
5. ✅ ربط الصفحات بالـ API + المحاكاة الحية من التسليمات الحقيقية
6. اختبار شامل + فيديو الديمو + تسليم
