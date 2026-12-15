# ICPC Hub — صفحة واحدة

## بالعربي

**إيه هي؟** منصة تدريب وإدارة مسابقات ICPC، عربية أولًا (RTL)، بتبنيها من
أجل هاكاثون JudgeCraft 2026. الفكرة إن فريق الجامعة يقدر يتدرّب، والمدرب
يشوف تقدم كل عضو، والمسابقة تشتغل من نفس المنصة.

**الوحدات الأربعة:**

1. **بنك المسائل** — ١٠١٠ مسألة منشورة بنصوص كاملة وأمثلة وحدود وتلميحات متدرجة،
   بفلاتر صعوبة وموضوع وحالة الحل، والبحث في الـ URL عشان اللينك يتشارك.
2. **التسليم والتصحيح** — محرر كود في المتصفح، تسليم بيتصحح على محرك معزول
   (Docker على host منفصل)، ونتيجة فيها الوقت والذاكرة والتستات، ونقاط بعد
   خصم التلميحات. المحرك لو وقع، الرسالة بتقول "التصحيح مش متاح" مش "جواب غلط".
3. **المحاكاة والمسابقات** — مسابقة بعدّاد ومسائل مرتّبة، scoreboard بيتحسب
   في السيرفر، وتجميد نتائج في آخر الدقايق، وfeed لحظي بيحترم التجميد.
4. **لوحة المدرب والمجتمع** — تقدم كل عضو على حدة، ونقاش تحت كل مسألة
   مقفول على المسجّلين.

**اللي شغال فعلاً اليوم:** الوحدات الأربعة، والحسابات (تسجيل، استعادة كلمة
المرور، حذف حساب)، والترتيب العام والملف العام، وحدود معدل على المسارات
الحساسة، وصفحات الشروط والخصوصية، وواجهة عربي/إنجليزي كاملة.

**اللي لسه مش مبني (بصراحة):** محرك التصحيح محتاج host (VPS أو Piston) —
الكود والتحقق مكتوبين، بس السيرفر العام مش متوصل بمحرك. مفيش إشعارات إيميل،
ولا مسابقات مجدولة تلقائيًا، ولا كشف غش معروض للطلبة.

**التقنية:** React + Vite (واجهة)، Express (API)، Supabase (Postgres + Auth)،
Vercel (استضافة)، محرك تصحيح Docker منفصل بيتكلم HTTP بتوكن.

## English

**What it is.** An Arabic-first (RTL) ICPC training and contest platform, built
for the JudgeCraft 2026 hackathon. A university team trains, a coach sees each
member's progress, and a contest runs end to end from the same place.

**The four units.**

1. **Problem bank** — 500 problems with full statements, samples, limits and
   graduated hints; filters by difficulty, topic and solved state; filters live
   in the URL so a view can be shared.
2. **Submission and judging** — an in-browser editor, submissions judged on an
   isolated Docker engine on a separate host, verdicts with time, memory, test
   results and points after hint penalties. If the engine is down the student
   sees "judging unavailable", never "wrong answer".
3. **Contests** — a timed contest with ordered problems, a server-computed
   scoreboard, a result freeze for the final minutes, and a live feed that
   respects the same freeze.
4. **Coach view and community** — per-member progress for coaches, and a
   per-problem discussion that is closed to signed-out visitors.

**Real today.** All four units, accounts (sign-up, password reset, account
deletion), public leaderboard and public profile, rate limits on sensitive
routes, terms and privacy pages, and a complete Arabic/English interface.

**Not built yet, stated plainly.** The judge engine needs a host (a VPS
running the Docker image, or Piston). The client, the contract and the
verification run are written and committed; the public deployment is not wired
to an engine yet. There are no email notifications, no automatically scheduled
contests, and no student-facing plagiarism report.

**Stack.** React + Vite front end, Express API, Supabase (Postgres + Auth),
Vercel hosting, and a separate Docker judge service reached over HTTP with a
bearer token.

## Screenshots

`docs/screenshots/demo/` — five screens at two widths (1440 and 390), dark, Arabic,
taken from a production build with zero horizontal overflow on any of them:
landing, start, problem bank, leaderboard, terms.

| File | Screen |
| --- | --- |
| `landing-1440.png` / `landing-390.png` | الصفحة الرئيسية |
| `start-1440.png` / `start-390.png` | ابدأ من هنا |
| `bank-1440.png` / `bank-390.png` | بنك المسائل |
| `leaderboard-1440.png` / `leaderboard-390.png` | الترتيب العام |
| `terms-1440.png` / `terms-390.png` | الشروط |

English pass of the same five screens (same build, LTR, English interface):
`landing-en-1440.png`, `start-en-1440.png`, `bank-en-1440.png`,
`leaderboard-en-1440.png`, `terms-en-1440.png` and the matching `-en-390` files.
