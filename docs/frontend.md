# الواجهة — المرحلة 4 و 5 (ربط الـ API + المحاكاة الحية)

```
src/
├── lib/
│   ├── api.js         # عميل fetch: التوكن، 401 → refresh، مهلة، أخطاء مفهومة
│   ├── endpoints.js   # كل نداءات الـ API بالاسم (login, problems, submissions…)
│   ├── adapters.js    # تحويل شكل الـ API لشكل الصفحة
│   ├── hooks.js       # useResource (طلب + حالة خطأ) و pollUntil
│   ├── session.js     # التوكن في sessionStorage
│   └── mode.js        # مصدر البيانات الحالي (عشان الشريط العلوي يقول الحقيقة)
├── lib/uiMaps.js      # خرائط العرض (المستوى والموضوع بالعربي)
└── pages/             # الصفحات الستة + landing
```

## الإعداد

```bash
cp .env.example .env          # VITE_API_URL=http://localhost:8787
npm install
npm run dev                   # http://localhost:5199
npm test                      # 8 اختبار للمحوّلات (API → شكل الصفحة)
node scripts/shoot.mjs        # صور لكل الصفحات في /downloads
```

- **مفيش أي مفتاح في كود الواجهة.** اللي فيها عنوان الـ API بس.
- التوكن بيقعد في `sessionStorage` (بيتمسح لما التاب يتقفل) — مش في `localStorage` الدائم ولا في الكود.

## كل صفحة بتقرا من فين

| الصفحة | الـ endpoints |
| --- | --- |
| `/` (landing) | مفيش نداءات — أرقام ثابتة وصفحة تعريفية |
| `/login` | `POST /api/auth/login` · `POST /api/auth/register` · `GET /api/auth/me` |
| `/problems` | `GET /api/problems` + `GET /api/submissions/mine` + `GET /api/leaderboard` |
| `/problem/:slug` | `GET /api/problems/:slug` (+ `POST /api/submissions` و`GET /api/submissions/:id` عند التسليم) |
| `/contest` | `GET /api/contests` → `/:slug` + `/:slug/scoreboard` + `/:slug/feed` + `GET /api/teams/mine` (تحديث كل 10 ثواني) |
| `/coach` | `GET /api/teams/mine` |
| `/profile` | `GET /api/auth/me` + `GET /api/submissions/mine` + `GET /api/problems` + `GET /api/leaderboard` + `GET /api/teams/mine` |

## لما الـ API يقع

كل صفحة بتقرا من الـ API بس، ومفيش بيانات تجريبية جوّه الواجهة. لو الطلب فشل
(شبكة، مهلة، 401، 404، 5xx) الصفحة بتعرض كارت خطأ بزرار **«حاول تاني»**،
وبنك المسائل بيفضل يعيد المحاولة بدل ما يعرض صفر مسائل.

**التسليم** كمان بيتوقف: مفيش «Accepted» وهمي ولا تصحيح من غير الـ API.

## التلميحات

- التلميحات بتتقري من جدول `problem_hints` (مؤلفة مع كل مسألة، 3 مستويات).
- التلميح بيتفتح **بترتيبه** بس: مينفعش تفتح التاني قبل الأول.
- كل مستوى ليه `penalty_pct` (0 / 10 / 20 في بنك المسائل الحالي)، والواجهة بتعرض
  النقاط الفعلية = نقاط المسألة × (1 − مجموع الخصم).
- **الخصم بيتطبق في السيرفر**: الواجهة بتبعت `hint_level` (رقم أعلى تلميح) جوه
  التسليم، والـ worker بيحسب النقاط من `problem_hints`. العميل عمره ما بيبعت نقاط.
- مفيش أي API مدفوع في المسار ده.

## التسليم والتصحيح

```js
POST /api/submissions  { problem_id, language, code, hint_level, contest_id? }
→ 202 { id, verdict: "pending" }
GET /api/submissions/:id        // polling كل 1.2 ثانية، لحد 120 ثانية
→ { verdict, tests_passed, tests_total, runtime_ms, memory_kb, points, compile_output, test_summary }
```

- `test_summary` بيوري تفاصيل **العينات بس**؛ التستات المخفية بتيجي «نجح/فشل» من غير بيانات.
- أخطاء الترجمة بتظهر في الكونسول زي ما الـ judge رجّعها (مقطوعة عند 4000 حرف في السيرفر).

## مراجعة الكود بعد القبول (مقفولة افتراضيًا)

- المسار موجود على السيرفر: `POST /api/submissions/:id/review`.
- بيشتغل بس لو `AI_REVIEW_ENABLED=1` في بيئة السيرفر؛ غير كده بيرجع 403.
- الواجهة بتسأل `GET /api/features` وبتوري الزرار لو `ai_review: true` — يعني
  **الزرار مش موجود** في التشغيل الافتراضي.
- التحليل نفسه ساكن (static) على السيرفر: تقدير تعقيد زمني/مكاني + ملاحظات أسلوب
  وأداء. مفيش أي نداء شبكة ولا مفتاح API.

## المحاكاة الحية

- التايمر من `start_time` / `end_time` الحقيقيين للـ contest (مش عدّاد محلي).
- الـ scoreboard من `/scoreboard`: بيتحسب في السيرفر بنمط ICPC (مسائل محلولة ثم
  جزاء، +20 دقيقة لكل محاولة غلط، وتجميد آخر `freeze_minutes`).
- التغذية من `/feed`: آخر التسليمات بأسماء الفرق وأكواد المسائل، بدون أي كود طالب.
- التحديث كل 10 ثواني (polling). الـ Realtime بيبقى تحسين لاحق.

## حدود معروفة (بصراحة)

1. **لسه مفيش مشروع Supabase**، فالـ API مش شغال على عنوان حقيقي. الصفحات كلها
   متأكدة في وضع الديمو، ومسار الـ API متأكد بالكود + الاختبارات + fixtures.
2. **مفيش اختبارات تفاعل آلية** — `npm test` بيغطي المحوّلات (API → شكل الصفحة)،
   و`scripts/shoot.mjs` بيصوّر كل الصفحات، وده اللي بنراجعه بصريًا. مفيش React
   Testing Library لسه.
3. الترتيب والـ scoreboard بيعيدوا الحساب من التسليمات في كل طلب؛ مناسب لحجم
   الديمو، ولو المنصة كبرت يتحوّل لـ view/materalized view.
4. `VITE_API_URL` لازم يكون مضاف في `ALLOWED_ORIGINS` على السيرفر، وإلا الـ CORS هيرفض.

## تحميل المحرر (lazy) — 9 ديسمبر 2026

`CodeEditor` (CodeMirror + حزم اللغات) بيتحمّل بـ `React.lazy` من صفحة حل المسألة،
وأسماء اللغات اللي بتتعرض في القايمة بقت في `src/lib/languages.js` لوحدها عشان
أي استيراد للأسماء ما يسحبش المحرر معاه.

قبل: حزمة `ProblemSolve` = 650KB (gzip 221KB) والمحرر جواها.
بعد: `ProblemSolve` = 19.6KB (gzip 6.6KB) + حزمة `editor` = 624KB بتتحمّل بعد
ما البيان والعدادات يظهروا، وليها حالة انتظار بنفس ارتفاع المحرر (`.editor-host--loading`)
عشان الصفحة ما تقفزش.
