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

بدون الـ judge، الـ API بيصحح على Piston العام تلقائيًا (بطيء وأقل أمانًا،
بس بيخلي الديمو شغال).

## المسارات

| المسار | الطريقة | مين | بيعمل إيه |
| --- | --- | --- | --- |
| `/healthz` | GET | أي حد | `{ok}` بس؛ تفاصيل الـ judge والطابور خلف `JUDGE_STATUS_TOKEN` |
| `/api/auth/register` | POST | أي حد | تسجيل `student` دايمًا + تأكيد إيميل؛ مفيش جلسة، ورد واحد لكل الحالات |
| `/api/auth/login` | POST | أي حد | دخول + قفل بعد 5 محاولات فاشلة |
| `/api/auth/refresh` | POST | أي حد | تجديد التوكن |
| `/api/auth/logout` | POST | مسجّل | إلغاء الجلسة عند Supabase |
| `/api/auth/me` | GET | مسجّل | بروفايل المستخدم الحالي |
| `/api/problems` | GET | أي حد | بنك المسائل (فلترة topic/difficulty/q/solved) |
| `/api/problems/:slug` | GET | أي حد | بيان المسألة + العينات + التلميحات |
| `/api/problems/:slug/stats` | GET | أي حد | نسبة القبول |
| `/api/problems/:slug/solution` | GET | مسجّل حلّها | الحل المرجعي |
| `/api/submissions` | POST | مسجّل | تسليم (حد 10/دقيقة) → `202 pending` |
| `/api/submissions/mine` | GET | مسجّل | تسليماتي |
| `/api/submissions/:id` | GET | صاحبها/مدربه/أدمن | تفاصيل تسليم |
| `/api/contests` | GET | أي حد | المسابقات |
| `/api/contests/:slug` | GET | أي حد | مسائل المسابقة + تسليماتي |
| `/api/contests/:slug/scoreboard` | GET | مسجّل | ترتيب الفرق (ICPC style + freeze) |
| `/api/teams/:id` | GET | عضو/مدرب/أدمن | لوحة الفريق + إحصائيات الأعضاء |
| `/api/teams/join` | POST | مسجّل | انضمام بكود الدعوة |
| `/api/teams/leave` | POST | مسجّل | الخروج من الفريق (الكتابة على `team_members` من السيرفر بس) |
| `/api/reviews` | GET/POST | مسجّل | مراجعات زملاء الفريق |

### شكل التسليم

```http
POST /api/submissions
Authorization: Bearer <access_token>
Content-Type: application/json

{ "problem_id": "uuid", "language": "cpp", "code": "int main(){…}", "contest_id": "uuid (اختياري)" }
```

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

## ليه التصحيح في الخلفية؟

الطلب بيرجع `202` فورًا، والطابور بيصحح. السببين: الكومبايل + التستات
بتاخد ثواني، وعدد التسليمات المتزامن لازم يكون محدود (2) وإلا الـ VPS بيغرق.

الطابور في الذاكرة دلوقتي (مناسب لنسخة واحدة). لو المنصة اتوسّعت، البديل
جاهز: `pg-boss` أو جدول `jobs` في Postgres — الواجهة بين الطابور والمحرك
موجودة في `server/src/judge/worker.js`.

## محرك التصحيح

| الوضع | متى | إيه اللي بيحصل |
| --- | --- | --- |
| `docker` (الأساسي) | الـ VPS شغال | حاوية معزولة لكل تسليم، `judge/README.md` |
| `piston` (fallback) | الـ VPS وقع أو `JUDGE_BACKEND=piston` | Piston العام، طلب لكل تست |

الاختيار في `JUDGE_BACKEND` (`auto` / `docker` / `piston`). في `auto` الـ API
بيفحص `/healthz` بتاع الخدمة كل 30 ثانية، ولو فشل بيروح لـ Piston ويسجّل
`judge.fallback_used` في اللوج.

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

```bash
cd server
npm run import:problems -- --file ../content/problems.json --dry-run
npm run import:problems -- --file ../content/problems.json
```

الشكل المتوقع موجود في أول `server/scripts/import-problem-bank.mjs`.

## الاختبارات

```bash
cd server && npm test          # 33 اختبار: مخرجات، تصنيف، scoreboard، فاليديشن
cd supabase/tests && npm test  # 38 اختبار RLS على Postgres حقيقي
cd judge && python3 runner.py < job.json   # اختبار الـ runner مباشرة
```

## حدود معروفة (بصراحة)

1. **الطابور في الذاكرة** — لو شغّلت أكتر من نسخة، كل نسخة ليها طابورها.
2. **قفل الدخول في الذاكرة** — نفس السبب. الحل الكامل: Redis أو جدول محاولات.
3. **قفل الدخول بيحمي مسارنا بس** — أي حد يقدر يكلم مشروع Supabase مباشرة؛
   Supabase عنده rate limit خاص بيه، لكنه مش قفل حساب.
4. **`AUTH_AUTO_CONFIRM`** — التسجيل بيعمل `email_confirm: true` عشان الديمو
   يبقى سريع. في الإنتاج الحقيقي شيلها وخلي تأكيد الإيميل شغال.
5. **الـ scoreboard بيتحسب لكل الفرق** — مفيش جدول `contest_teams` لسه؛
   كل فريق في `teams` بيدخل في ترتيب المسابقة العامة.
6. **Realtime** — البث اللحظي للـ scoreboard (المرحلة 5) لسه مش مربوط؛
   الـ endpoint بيرجّع لقطة كاملة، والواجهة بتعمل poll.
