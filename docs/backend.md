# الباك إند — المرحلة 2 و 3

```
الواجهة (React) ──▶ server/ (Node + Express) ──▶ Supabase (Postgres + Auth)
                            │
                            └──▶ judge/ (Docker sandbox على VPS)
                                   └─ fallback: Piston العام
```

## تشغيل سريع

```bash
# 1) قاعدة البيانات
cd supabase/tests && npm install && npm test     # يتأكد إن الـ migrations سليمة
#    بعدين على Supabase: supabase db push  (شوف supabase/README.md)

# 2) الـ API
cd server
cp .env.example .env        # املأ SUPABASE_URL و المفاتيح
npm install
npm run dev                 # http://localhost:8787
curl localhost:8787/healthz

# 3) الـ judge (على الـ VPS)
#    الخطوات كاملة في judge/README.md
```

بدون الـ judge، التسليم بيرجع `internal_error` واضح. Piston (خدمة عامة) مقفول
افتراضيًا ومحتاج `JUDGE_FALLBACK_TO_PISTON=1` صريح — عشان مفيش كود طالب يطلع
لخدمة برّه من غير قرار واعي.

## المسارات

| المسار | الطريقة | مين | بيعمل إيه |
| --- | --- | --- | --- |
| `/healthz` · `/api/health` | GET | أي حد | نفس المعالج: 200 مع `{ok:true}` لو قاعدة البيانات ردّت، و503 مع `{ok:false}` لو وقعت. تفاصيل الـ judge والطابور خلف `JUDGE_STATUS_TOKEN` |
| `/api/features` | GET | أي حد | أعلام التشغيل (مراجعة الكود، محرك الـ judge، حدود التسليم) — مفيش أي سر |
| `/api/auth/register` | POST | أي حد | تسجيل `student` دايمًا + تأكيد إيميل؛ مفيش جلسة، ورد واحد لكل الحالات |
| `/api/auth/login` | POST | أي حد | دخول + قفل بعد 5 محاولات فاشلة |
| `/api/auth/refresh` | POST | أي حد | تجديد التوكن |
| `/api/auth/logout` | POST | مسجّل | إلغاء الجلسة عند Supabase |
| `/api/auth/me` | GET | مسجّل | بروفايل المستخدم الحالي (فيه الجامعة/الكلية وتاريخ الانضمام) |
| `/api/problems` | GET | أي حد | بنك المسائل (فلترة topic/difficulty/q/solved) + محاولات/نسبة حل لكل مسألة |
| `/api/problems/:slug` | GET | أي حد | بيان المسألة + العينات + التلميحات **المفتوحة بس** + العدد الكلي ونسبة الخصم + نسبة القبول |
| `/api/problems/:slug/hints` | POST | مسجّل | فتح التلميح اللي بعده: السيرفر بيحدد المستوى وبيسجّله في `audit_log` ويرجّع نص التلميح ده بس |
| `/api/problems/:slug/stats` | GET | أي حد | نسبة القبول |
| `/api/problems/:slug/solution` | GET | مسجّل حلّها | الحل المرجعي |
| `/api/submissions` | POST | مسجّل | تسليم (حد 10/دقيقة) → `202 pending` |
| `/api/submissions/mine` | GET | مسجّل | تسليماتي |
| `/api/submissions/:id` | GET | صاحبها/مدربه/أدمن | تفاصيل تسليم |
| `/api/submissions/:id/review` | POST | صاحب التسليم | مراجعة كود بعد القبول — **مقفولة افتراضيًا** (`AI_REVIEW_ENABLED`) |
| `/api/contests` | GET | أي حد | المسابقات |
| `/api/contests/:slug` | GET | أي حد | مسائل المسابقة + تسليماتي |
| `/api/contests/:slug/scoreboard` | GET | مسجّل | ترتيب الفرق (ICPC style + freeze) |
| `/api/contests/:slug/feed` | GET | مسجّل | آخر 20 تسليم في المحاكاة (فريق + كود مسألة + نتيجة + وقت) بدون أي كود طالب — بيحترم نفس **freeze** الـ scoreboard |
| `/api/teams/mine` | GET | مسجّل | فريقك (كعضو أو مدرب) + أرقام الأعضاء + إتقان المواضيع + نشاط 7 أيام + ترتيب الفريق |
| `/api/teams/:id` | GET | عضو/مدرب/أدمن | نفس لوحة الفريق لفريق محدد |
| `/api/teams/join` | POST | مسجّل | انضمام بكود الدعوة |
| `/api/teams/leave` | POST | مسجّل | الخروج من الفريق (الكتابة على `team_members` من السيرفر بس) |
| `/api/teams/contests` | GET | عضو/مدرب | مسابقات فريقي الداخلية (وضع الفريق) |
| `/api/teams/contests` | POST | مدرب/أدمن | إنشاء مسابقة داخلية على مسائل مختارة (حد 12 مسألة) |
| `/api/teams/contests/:id` | GET | عضو/مدرب/أدمن | تفاصيل المسابقة + ترتيب الأعضاء + مقارنة المواضيع |
| `/api/teams/contests/:id/cancel` | POST | مدرب/أدمن | إلغاء مسابقة لسه مابدأتش |
| `/api/reviews` | GET/POST | مسجّل | مراجعات زملاء الفريق |
| `/api/leaderboard` | GET | مسجّل | ترتيب الطلاب (مسائل مختلفة محلولة) + ترتيبك |

### شكل التسليم

```http
POST /api/submissions
Authorization: Bearer <access_token>
Content-Type: application/json

{ "problem_id": "uuid", "language": "cpp", "code": "int main(){…}", "contest_id": "uuid (اختياري)" }
```

`hint_level` مش بيتاخد من الـ body: السيرفر بيقرا أعلى تلميح **اتفتح فعلًا** من
`audit_log` (سجل فتح التلميحات) ويحسب بيه. العميل يقدر يبعت الحقل للتوافق بس
قيمته بتتجاهل. النقاط:

```
نقاط التسليم = نقاط المسألة × (1 − مجموع penalty_pct للتلميحات المفتوحة)
```

العميل عمره ما بيبعت `points` ولا `verdict` — أي حقل زيادة بيتشال في الفاليديشن.

```json
202 { "id": "…", "verdict": "pending", "message": "التسليم اتسجل وجاري التصحيح" }
```

بعد ثواني:

```http
GET /api/submissions/<id>
200 {
  "verdict": "accepted",
  "points": 300,
  "runtime_ms": 31,
  "tests_passed": 12, "tests_total": 12,
  "test_summary": [
    { "index": 0, "status": "pass", "is_sample": true, "time_ms": 4 },
    { "index": 1, "status": "wrong_answer", "is_sample": false }
  ]
}
```

`test_summary` بيوري تفاصيل العينات بس. التستات المخفية بتظهر كـ نجح/فشل
من غير أي بيانات منها.

## وضع الفريق (مسابقات داخلية)

مسابقة الفريق هي صف في `contests` بـ `team_id` مش null (migration
`0011_team_mode.sql`)، مش جدول جديد. السبب: التسليم والتصحيح والقفل قبل
البداية مبنيين على `submissions.contest_id` و `contest_problems`، فإعادة
استخدامهم بتخلي اللاعب يسلم من صفحة المسألة العادية `?contest=<slug>`.

- المسابقة خاصة دايمًا (`is_public = false` مفروض بـ check constraint).
- الترتيب **بالعضو** مش بالفريق (`lib/teamMode.js`)، وقواعده ICPC: محلولة،
  وبعدها عقوبة 20 دقيقة لكل محاولة غلط قبل القبول. مفيش freeze: اللوحة خاصة
  بالفريق وأعضاؤه شايفين مسائلها.
- مسائل مسابقة الفريق بتتقفل على **أعضائه** قبل البداية بس؛ باقي المنصة
  بيفضل يشوف المسائل عادي، والمدرب مش بيتقفل عليه (هو اللي بيدير الجولة).
- الأعضاء بيشوفوا أرقام مجمّعة بس (محلولة/محاولات/مواضيع) — مفيش أي كود.
- قبل النشر: لازم `0011_team_mode.sql` يتطبق، وإلا استعلام القفل بيسأل عن
  عمود `team_id` مش موجود.

## ليه التصحيح في الخلفية؟

الطلب بيرجع `202` فورًا، والطابور بيصحح. السببين: الكومبايل + التستات
بتاخد ثواني، وعدد التسليمات المتزامن لازم يكون محدود (2) وإلا الـ VPS بيغرق.

الـ submission نفسه هو صف الشغل الدائم في Postgres. كل مسارات الشغل (الطلب
الـ serverless، الجدولة المحلية، إعادة التصحيح، والكنس) تستخدم حجزًا شرطيًا
واحدًا في `server/src/judge/lease.js`: الصف لازم يكون `pending` وحجز
`judged_at` فاضي أو أقدم من دقيقتين. كتابة النتيجة مش مسموحة إلا لنفس الحجز
والصف لسه `pending`؛ لو عملية تانية خدت الحجز، النتيجة القديمة بتترفض
(حتى لو كانت خطأ داخلي)، وبالتالي ما ينفعش تكتب فوق نتيجة أحدث.

الكلام ده لو `JUDGE_QUEUE_MODE=legacy` (الافتراضي، من غير migration جديد).
الجدولة المحلية والتزامن لكل عملية، والاسترداد يعتمد على الـ sweep/recheck.
حجز الـ legacy يعتمد على ساعة الـ API، فلازم الساعات متزامنة.

### الوضع الموزّع (Postgres queue) — opt-in فقط

المرحلة الجديدة تضيف migration `0014_judge_distributed_queue.sql` وجداول
حجز وتحكم **خاصة بالسيرفر**، لكن الصف `submissions` نفسه يظل وحدة الشغل.
الـ API في `postgres` mode يكتب التسليم ويرجع 202، ولا يستدعي الـ judge
ولا يحتفظ بطابور في الذاكرة؛ مشغّل مستقل يلتقط أقدم صف متاح ويكمله.
التسليمات الموجودة بالفعل لا تحتاج نسخها لجدول jobs أو dual write.

- معاملات Postgres القصيرة بتسلسل claim/renew/finalize بقفل advisory واحد.
  سقف الحجز العالمي 6 افتراضيًا (`judge_queue_control.max_active`، 1–12).
  `JUDGE_CONCURRENCY` عدد lanes في العملية فقط، وليس حد عالمي.
- كل حجز له UUID جديد ووقت انتهاء بساعة قاعدة البيانات (120 ثانية).
  الـ worker يجدّد الحجز كل 30 ثانية؛ لو مات أو فقد الاتصال، الحجز ينتهي،
  ومشغّل آخر يلتقطه. نفس الـ UUID لازم يكون صالحًا وغير منتهي لكتابة نتيجة.
- لا يمكن للـ client قراءة جداول الحجز أو استخدام RPCs؛ التنفيذ service_role
  فقط، ونتيجة التصحيح تكتب الأعمدة المسموحة دون بيانات الطالب الأخرى.
- تفاصيل `durable_queue` (pending، active_leases، recoverable، oldest_pending_age_s،
  global_limit) موجودة خلف توكن الحالة الموجود أصلًا، مش في health العام.
- الضمان هو حد عالمي للحجوزات **الصالحة** وعدم قبول نتائج العمال القدامى أو
  المكررة. لو عملية فقدت الحجز وهي بتنفذ في محرك خارجي، ممكن التنفيذ نفسه
  يتكرر؛ لازم المحرك له حدود CPU/تزامن مستقلة. لا نعد بـ exactly-once execution.
- مشغّل polling بانتظار عند امتلاء السعة أو خلو الطابور، وbackoff عند أخطاء DB.
  SIGTERM يوقف استقبال شغل جديد، وينتظر الشغل الجاري حتى مهلة الإغلاق.
  الـ kill الإجباري يترك الصف لاسترداد الحجز المنتهي.

#### تشغيل staging (مش production تلقائيًا)

1. على قاعدة بيانات staging منفصلة فقط، طبّق migration بعد مراجعتها.
   لا تفعّل الوضع الموزع مع أي worker قديم؛ لازم توقف/تصرّف العمليات القديمة
   وتنتظر أي حجوزات legacy قصيرة تنتهي (120 ثانية).
2. على الـ API والـ workers معًا اضبط `JUDGE_QUEUE_MODE=postgres`، وباقي
   إعدادات staging المعتادة بمفاتيحها الخاصة. لا تستعمل مفاتيح الإنتاج.
   `JUDGE_BACKEND=none` يظل يقفل استقبال التصحيح؛ المشغّل يحتاج backend
   مفعّل ومصرح به. ما فيش تغيير في سياسات إرسال التستات للخدمات العامة.
3. من checkout المشغّل:

```sh
cd server
npm ci
# متغيرات staging مضبوطة من بيئة المشغّل، وليس في الكود.
npm run judge:worker
```

ابدأ worker واحدًا، ثم زيادة العدد بعد قياس الـ backlog والـ judge. عدّل
`max_active` من قاعدة البيانات فقط حسب السعة المعتمدة، وليس من كل عامل.
راقب oldest pending age وrecoverable leases. التزامن العالمي لا يحل وحده
مشكلة قبول backlog غير محدود؛ أبقِ rate limits وراقب نمو الصفوف.

الرجوع للـ legacy: أوقف كل مشغلات postgres والـ sweep، انتظر انتهاء الحجوزات
الجارية (أو اكتمالها)، ثم ارجع بكل API/worker إلى legacy معًا. لا تمزج
النظامين، ولا تحذف migration أو صفوف submissions من أجل الرجوع.

#### اختبار وقياس محلي حقيقي بدون Supabase أو traffic خارجي

```sh
cd supabase/tests
npm ci
npm test
```

الـ harness الموجود ينشئ PostgreSQL مؤقتًا ويطبق كل migrations وfixtures،
ويختبر RPCs تحت دور service_role مع 8 اتصالات متنافسة وحد عالمي 3، ويختبر
تجديد الحجز/فشل عامل وإعادة الاستلام/رفض النتيجة القديمة. بعدها يطبع
`JUDGE_QUEUE_BENCHMARK` بعد 120 عملية claim/finalize حقيقية للصفوف
التجريبية. ده **قياس Postgres المحلي للحجز والكتابة فقط**، مش قياس سرعة
محرك C++/Python/Java أو الإنتاج. في CI ما فيش مفاتيح حقيقية ولا نشر.

اختبارات وحدة الـ worker والـ API بدون اتصال بخدمات خارجية:

```sh
cd server
npm ci
node --test test/judge-distributed.test.mjs
npm test
```

اختبارات التزاحم والاسترداد (بدون اتصال بالخدمات):
```bash
cd server
node --test test/judge-lease.test.mjs
node scripts/benchmark-judge-lease.mjs 1000 8
```

نتائج القياس synthetic في الذاكرة فقط (p50/p95 ورفض الطلبات المكررة)، مش
قياس throughput لإنتاج Postgres أو محرك التصحيح. قياسات قاعدة البيانات الحقيقية
تتعمل لاحقًا في بيئة staging منفصلة، بعد اعتماد حد التزامن والمشغّل الدائم.

## محرك التصحيح

| الوضع | متى | إيه اللي بيحصل |
| --- | --- | --- |
| `docker` (الأساسي) | الـ VPS شغال | حاوية معزولة لكل تسليم، `judge/README.md` |
| `piston` (fallback) | `JUDGE_FALLBACK_TO_PISTON=1` أو `JUDGE_BACKEND=piston` — **مقفول افتراضيًا** | Piston العام، طلب لكل تست، بميزانية `PISTON_MAX_CALLS`/`PISTON_WINDOW_MS` |

الاختيار في `JUDGE_BACKEND` (`auto` / `docker` / `piston`). في `auto` الـ API
بيفحص `/healthz` بتاع الخدمة كل 30 ثانية. لو الـ service مش شغال والـ fallback
مقفول، التسليم بيرجع `judge_unavailable` — مفيش أي إرسال برّه. لما الـ fallback
يتفتح: `judge.piston_enabled` عند التشغيل، `judge.fallback_used` لكل مرة،
و`judge.piston_budget_exhausted` لما الميزانية تخلص.

**عقد الـ host بالتفصيل** — شكل الطلبات والردود، معرّفات اللغات، الأخطاء، والإعدادات، وقائمة تحقق بتتشغل بعد أي تغيير: `docs/judge-host.md`.

**فرق لازم تعرفه:** العزل في Docker إحنا مسؤولين عنه ومتحكمين فيه. في Piston
العام، العزل مسؤولية خدمة تانية، وفيه rate limit (حوالي 5 طلبات/ثانية)،
ومفيش ضمان إن التستات مش بتتخزن عندهم. عشان كده هو للديمو، مش للتحكيم.

## كشف التشابه

بيشتغل تلقائيًا بعد كل تسليم مقبول: بيقارن مع آخر 50 تسليم مقبول لنفس
المسألة (نفس اللغة)، ولو عدّى الحد بيكتب صف في `submission_similarity`.

رقمين منفصلين، وكل واحد بيدل على حاجة:

| الرقم | إيه اللي بيقيسه | بيدل على إيه |
| --- | --- | --- |
| `text_score` | بصمات k-gram على التوكنز الحرفية | نسخ حرفي (دليل قوي) |
| `structure_score` | بصمات على التوكنز المطبَّعة + شكل الأقواس + منحنى العمق | نفس البنية بأسماء مختلفة (مؤشر) |

التصنيف: `text_score ≥ 85` → "نسخ شبه حرفي"، أو `structure_score ≥ 97` مع
`text_score ≥ 40` → "نفس البنية بأسماء مختلفة". **مفيش عقوبة تلقائية** —
التقرير للمراجعة البشرية:

```bash
cd server
npm run similarity:report -- --problem power-grid
```

الحد المعروف: مش محلل AST حقيقي، فممكن حلين مختلفين لمسألة صغيرة يتشابهوا
بنيويًا. عشان كده الرقمين بيتعرضوا مع بعض والقرار بشري.

## استيراد بنك المسائل

بنك المسائل في برانش `content/problem-bank` متقسم أربع ملفات (مسائل/تستات/تلميحات/حلول).
سكريبت الدمج بيحوّلها لملف واحد بالشكل اللي الاستيراد بيفهمه، وبيتحقق منه بنفس السكيما:

```bash
cd server

# 1) دمج + تحقق (بياخد data/problems/*.json ويكتب content/problems.json)
npm run content:merge -- --dir ../data/problems --out ../content/problems.json

# 2) استيراد في الداتابيز
npm run import:problems -- --file ../content/problems.json --dry-run
npm run import:problems -- --file ../content/problems.json
```

التحويلات اللي بيعملها الدمج (كلها مقصودة ومكتوبة في أول السكريبت):
صعوبة عربي → `Easy/Medium/Hard` · `constraints` نص → مصفوفة ·
تلميح `level` → `title` + `penalty_pct` (0/10/20) · `cpp17` → `cpp` · كود المسألة `A..T`.

## محاكاة تجريبية جاهزة للتطوير

`supabase/seed/0002_demo_contest.sql` بيعمل مسابقة شغالة "دلوقتي" (بدأت من ساعتين،
هتقفل بعد 3 ساعات) وفيها 5 مسائل من البنك. شغّله بعد استيراد البنك، وبعد كده
صفحة المحاكاة هتلاقي تايمر وscoreboard حقيقيين.

## مراجعة الكود بعد القبول (المرحلة 4)

`POST /api/submissions/:id/review` — **مقفولة افتراضيًا** بـ `AI_REVIEW_ENABLED=0`.
لما تتفتح، السيرفر بيرجّع:

```json
{
  "generated_by": "static-analyzer",
  "time_complexity": "O(n log n) تقريبًا",
  "space_complexity": "O(n) تقريبًا",
  "notes": [{ "level": "أداء", "text": "…" }],
  "basis": "حلقة واحدة + فرز · hash map/set"
}
```

التحليل ساكن (شكل الحلقات، الفرز، البحث الثنائي، الاستدعاء الذاتي، الـ memo) —
مفيش أي نداء شبكة ولا مفتاح API، والتقدير مكتوب صراحة إنه تقديري. لو حبيت
تحط موديل لغوي مكانه، نقطة الاستبدال واحدة: `generateReview` في
`server/src/lib/codereview.js`، والمسار والصلاحيات ما بيتغيّرش.

## الاختبارات

```bash
cd server && npm test          # 244 اختبار: مخرجات، تصنيف، scoreboard، فاليديشن، أخطاء HTTP
cd supabase/tests && npm test  # 43 اختبار RLS على Postgres حقيقي
cd judge && python3 runner.py < job.json   # اختبار الـ runner مباشرة
```

## حدود معروفة (بصراحة)

1. **الجدولة** — legacy هو الافتراضي. الوضع postgres بعد cutover منسق يوفر حد حجوزات عالمي ومشغّلًا مستقلًا، لكن يلزم اختبار staging لمحرك التصحيح ومراقبة backlog قبل أي توسعة إنتاجية.
2. **قفل الدخول في الذاكرة** — نفس السبب. الحل الكامل: Redis أو جدول محاولات.
3. **قفل الدخول بيحمي مسارنا بس** — أي حد يقدر يكلم مشروع Supabase مباشرة؛
   Supabase عنده rate limit خاص بيه، لكنه مش قفل حساب.
4. **`AUTH_AUTO_CONFIRM`** — التسجيل بيعمل `email_confirm: true` عشان الديمو
   يبقى سريع. في الإنتاج الحقيقي شيلها وخلي تأكيد الإيميل شغال.
5. **الـ scoreboard بيتحسب لكل الفرق** — مفيش جدول `contest_teams` لسه؛
   كل فريق في `teams` بيدخل في ترتيب المسابقة العامة.
6. **Realtime** — البث اللحظي لسه مش مربوط؛ `/scoreboard` و`/feed` بيرجّعوا
   لقطة كاملة، والواجهة بتعمل poll كل 10 ثواني. ده كافي للديمو، والـ Realtime
   تحسين لاحق مش شرط.
7. **الترتيب بيتحسب من التسليمات في كل طلب** — بسيط ومظبوط، بس مش scalable
   لو المنصة كبرت (الحل: view أو materialized view).
8. **مراجعة الكود تحليل ساكن** — تقدير تعقيد من شكل الكود، مش قياس تنفيذ.
