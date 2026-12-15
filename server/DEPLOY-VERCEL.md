# تشغيل الـ API على Vercel

الملف ده هو اللي محتاجه مشروع Vercel بالظبط: الإعدادات، المتغيرات، وحدود المنصة
الحقيقية. الـ Express app نفسه ما اتغيرش — `api/index.js` بينادي `createApp()`
من غير `listen`، و`vercel.json` بيحوّل كل المسارات على الدالة دي.

## إعدادات المشروع

| الإعداد | القيمة |
| --- | --- |
| Root Directory | `server` |
| Framework Preset | Other (Framework = null في `vercel.json`) |
| Build Command | فاضي (مفيش build) |
| Install Command | `npm install` |
| Output Directory | فاضي |
| Node.js Version | 20.x أو 22.x |
| Region | أقرب منطقة للمستخدم (مثلًا `fra1`) — الدالة بتتنفذ في منطقة واحدة |

`vercel.json` بيظبط الدالة: `maxDuration: 60` ثانية و`memory: 1024` ميجا،
وrewrite من `/(.*)` على `/api`.

## المتغيرات (Environment Variables)

### لازم

| الاسم | القيمة |
| --- | --- |
| `NODE_ENV` | `production` |
| `TRUST_PROXY` | `1` (Vercel = هوب proxy واحدة) |
| `SUPABASE_URL` | `https://<project>.supabase.co` |
| `SUPABASE_ANON_KEY` | المفتاح العام |
| `SUPABASE_SERVICE_ROLE_KEY` | المفتاح السرّي (سيرفر بس) |
| `ALLOWED_ORIGINS` | `https://icpc-hub.vercel.app` — من غير `localhost` وإلا الـ config بيرفض يقلع في الإنتاج |
| `JUDGE_BACKEND` | `judge0` (خدمة مستضافة، من غير سيرفر) أو `docker` (خدمة الـ judge على VPS) |
| `JUDGE0_ALLOW_HIDDEN_TESTS` | `1` — إلزامي مع `JUDGE_BACKEND=judge0`، وإلا السيرفر يرفض يقلع (شوف تحت) |
| `JUDGE_SERVICE_URL` | مع `docker` بس: عنوان خدمة الـ judge اللي **Vercel** يقدر يوصله (مش `127.0.0.1`) |
| `JUDGE_SERVICE_TOKEN` | مع `docker` بس: نفس التوكن اللي في `/etc/icpc-hub/judge.env` على الـ VPS |
| `JUDGE_TIMEOUT_MS` | `45000` — أقل من `maxDuration` بـ 15 ثانية هامش |
| `JUDGE_FALLBACK_TO_PISTON` | `0` |
| `PISTON_ALLOW_HIDDEN_TESTS` | `0` |
| `JUDGE_INLINE_BUDGET_MS` | `45000` — أقصى وقت التصحيح جوّه الطلب (الافتراضي 20000) |

### اختياري

| الاسم | الاستخدام |
| --- | --- |
| `JUDGE0_URL` | افتراضيًا `https://ce.judge0.com`. أي نسخة Judge0 بنفس الـ API تنفع |
| `JUDGE0_TIMEOUT_MS` | افتراضيًا `45000` — سقف نداء واحد (الدفعة كلها جواه) |
| `JUDGE0_MAX_CALLS` / `JUDGE0_WINDOW_MS` | ميزانية الدفعات (`600` في الساعة) — بعدها "التصحيح مش متاح" بدل ما نصحح على العمياني |
| `MEMGRAPH_URI` | اختياري. لما يتظبط (Bolt، مثلًا `bolt://host:7687`) جراف المعرفة بياخد بياناته من Memgraph بدل جراف Postgres. من غيره الميزة شغالة بالكامل على Postgres |
| `MEMGRAPH_USER` / `MEMGRAPH_PASSWORD` | بيانات الدخول لـMemgraph لو الـinstance محتاجها |
| `BROWSERLESS_TOKEN` | اختياري. توكن Browserless للتحقق من لينكات «مصادر المذاكرة» بمتصفح حقيقي (بنشيل اللينك الميت ونستخدم عنوان الصفحة الحقيقي). من غيره التحقق بيتخطى والكارت شغال زي ما هو |
| `BROWSERLESS_URL` | اختياري. عنوان خدمة Browserless لو مش `production-sfo` (مثلًا `https://production-lon.browserless.io`) |
| `SERPAPI_KEY` | اختياري. مفتاح SerpApi لميزة «مصادر مذاكرة للموضوع» في صفحة المسألة. من غيره المسار بيرد `available:false` والكارت بيختفي. الكاش ٦ ساعات لكل موضوع، وفيه سقف نداءات داخلي (`SERPAPI_MAX_CALLS` غير مستخدم — السقف 200 في العملية) لأن الرصيد ألف بحث إجمالي |
| `JUDGE0_API_KEY` | بس لو النسخة المستضافة بتطلب `X-Auth-Token` (مش `ce.judge0.com`) |
| `JUDGE_FALLBACK_TO_JUDGE0` | `0` افتراضيًا. `1` = docker الأول وJudge0 لو وقع |
| --- | --- |
| `JUDGE_SWEEP_TOKEN` | 32 حرف عشوائي على الأقل. من غيره مسار الكنس `/api/internal/judge/sweep` بيرجع 404 |
| `JUDGE_STATUS_TOKEN` | لو حابب تقرأ حالة الـ judge من برّه |
| `PORT` | مش مستخدم على Vercel — سيبها فاضية |

### تغيير محرك التصحيح على نشر شغال

الـ deployment بيفضل شايل نسخة الإعدادات اللي اتولد بيها. الترتيب الآمن:

1. انشر الكود الجديد الأول وهو لسه على `JUDGE_BACKEND` القديم — السلوك ما
   بيتغيرش خالص.
2. بعدين غيّر `JUDGE_BACKEND=judge0` و`JUDGE0_ALLOW_HIDDEN_TESTS=1`.
3. اعمل redeploy لنفس الـ commit، عشان النسخة الجديدة تاخد الإعدادات الجديدة.

متعكسش الترتيب: كود قديم + `JUDGE_BACKEND=judge0` = الـ config بيرفض يقلع
(الـ enum مش عارف القيمة) = الموقع كله واقع.

### الفرونت إند (مشروع Vercel التاني)

`VITE_API_URL` = أصل الـ API بس، من غير `/api` في الآخر، لأن الكود بيضيف
`/api/...` بنفسه. مثلًا `https://icpc-hub-api.vercel.app`. المتغير ده بيتقرأ
**وقت البناء**، فأي تغيير فيه محتاج redeploy للفرونت.

## الـ cron: لازم تعرف الخطة قبل ما تحطه

كنس الصفوف الـ `pending` بيتنادى من `GET /api/internal/judge/sweep` بتوكن.

- **Hobby**: الكرون مرة واحدة في اليوم كحد أقصى، وأي تعبير أسرع من كده
  **يفشل النشر**. يعني `* * * * *` مش هينفع خالص.
- **Pro**: مرة في الدقيقة، وينفع.

عشان كده `vercel.json` مفيهوش `crons` دلوقتي: النشر مايفشلش على أي خطة.
التصحيح الأساسي بيحصل **جوّه الطلب** (تحت)، والكنس شبكة أمان للحالات اللي
بتتأخر. لو عايز الكنس كل دقيقة على Hobby، حطه في crontab على الـ VPS:

```cron
* * * * * curl -fsS -H "x-judge-sweep-token: $TOKEN" https://<api-domain>/api/internal/judge/sweep >/dev/null
```

أو على Pro ضيف في `vercel.json`:

```json
"crons": [{ "path": "/api/internal/judge/sweep", "schedule": "* * * * *" }]
```

## إزاي التصحيح بيشتغل على serverless

مفيش عملية طويلة الأمد، فالحل:

1. `POST /api/submissions` على serverless بيصحح **جوّه الطلب** بميزانية
   `JUDGE_INLINE_BUDGET_MS`. لو خلص، الرد 202 ومعاه `verdict` النهائي
   و`judged_inline: true`. لو الميزانية خلصت، الرد 202 و`pending` والصف يستنى الكنس.
2. الكنس بياخد أقدم الصفوف الـ `pending` (٥ في النداء)، بيصححها بميزانية،
   وبيتخطى أي صف بيتصحح في نفس اللحظة.

يعني حكم بطيء (قرب `JUDGE_TIMEOUT_MS`) مش بيضيّع التسليم، بس المستخدم بيشوف
`pending` لحد ما الكنس يلقطه. من غير كنس (Hobby من غير crontab خارجي) الصفوف
اللي بتتأخر بتفضل `pending`.

## حدود المنصة (من توثيق Vercel، مش مفترضة)

- مدة الدالة: Hobby 300 ثانية كحد أقصى، Pro 800، Enterprise 1800. إحنا حاطين 60.
- الذاكرة: Hobby 2 جيجا، Pro/Ent 4 جيجا. إحنا حاطين 1024 ميجا.
- حجم الـ body: 4.5 ميجا افتراضيًا. الكود نفسه بيقبل 96 كيلو للـ JSON و2 ميجا لطلب الـ judge.
- الـ response: 4.5 ميجا (مش مشكلة هنا).
- الكرون: Hobby مرة/يوم، Pro مرة/دقيقة.

## اتقاس فعليًا (تشغيل محلي بـ `VERCEL=1` على نفس قاعدة البيانات)

- `/healthz` → 200.
- تسليم على مسألة فيها 13 تست: 202 بعد **3.5 ثانية** بالـ verdict النهائي،
  منهم ~1.06 ثانية تصحيح فعلي.
- الكنس: بدون توكن 404، بتوكن غلط 404، بتوكن صح 200 و`picked:1, judged:1` في 1.36 ثانية.

**ما اتقاسش**: زمن الـ cold start على Vercel نفسه (محتاج نشر حقيقي)، وزمن التصحيح
مع خدمة judge شغالة فعلًا.
