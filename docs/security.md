# الأمان — من الدليل للكود

كل بند في `دليل الأمان الشامل` اتحول لحاجة في الكود. الجدول ده هو الخريطة:
**تهديد → حماية → إزاي تتأكد بنفسك**.

---

## 1) عزل تنفيذ الكود (أخطر نقطة)

| التهديد | الحماية | المكان |
| --- | --- | --- |
| كود الطالب يوصل للسيرفر | حاوية جديدة لكل تسليم، بتتشال بعدها | `judge/server.mjs` → `dockerArgs()` |
| الكود يتصل بالنت | `--network none` | نفس المكان |
| الكود يقرا ملفات المضيف | `--read-only` + `--tmpfs /tmp` بس | نفس المكان |
| كود الطالب ياخد root | `--cap-drop ALL` + `no-new-privileges` + `--read-only`، والـ runner (root جوه الحاوية) بينزل بالطفل لـ uid 65534 قبل `exec` | `judge/runner.py` → `limit_setter()` |
| كود الطالب يقتل الـ runner أو يكتب على `/proc` بتاعه | الطفل بمستخدم تاني (kill محتاج نفس الـ uid) + `PR_SET_DUMPABLE=0` على الـ runner | `runner.py` → `limit_setter()` + `harden_self()` |
| كود الطالب يزوّر نتيجة التصحيح على stdout | رد الـ runner موقّع HMAC-SHA256 بمفتاح عشوائي لكل job (في الذاكرة، على stdin) والسيرفر بيقبل بس التوقيع الصح مع exit code = 0 | `judge/verify.mjs` + `judge/server.mjs` |
| تسليم ياخد وقت غير محدود | سقف مطلق `JUDGE_MAX_TOTAL_MS` (45 ثانية) مهما كان عدد التستات | `judge/server.mjs` |
| حاوية بتفضل شغالة بعد ما الـ API سحب | `AbortController` على الطلب → `docker kill` فورًا | `judge/server.mjs` |
| استهلاك كل موارد السيرفر | `--memory` + `--cpus 0.5` + `--pids-limit 64` | `dockerArgs()` |
| حلقة لا نهائية | `RLIMIT_CPU` + `subprocess timeout` + `docker kill` عند تخطي الوقت الكلي | `judge/runner.py` + `server.mjs` |
| تفجير الذاكرة | `RLIMIT_AS` (بايثون/C++) و `-Xmx` (جافا) | `runner.py` |
| طباعة جيجابايتات | `RLIMIT_FSIZE` = 8MB + قراءة محدودة | `runner.py` |
| كود بيحاول يهرب من الـ sandbox | مفيش حاجة يهرب ليها: مفيش شبكة، مفيش صلاحيات، مفيش كتابة | — |

**إزاي تتأكد:**

```bash
cd judge && sudo -u icpc-judge ./smoke-test.sh
```

لازم تشوف `time_limit` للحلقة اللانهائية، و`runtime_error` لمحاولة الاتصال
بالشبكة، و`memory_limit` لطلب ذاكرة أكبر من الحد.

**ملاحظة مقصودة:** كود الطالب يقدر يقرا `/etc/passwd` **جوه الحاوية** —
ده ملف الحاوية نفسها (نسخة Docker)، مش ملف السيرفر، ومفيش فيه أي بيانات
حقيقية. ده سلوك متوقع ومش ثغرة.

---

## 2) المصادقة والصلاحيات

| التهديد | الحماية | المكان |
| --- | --- | --- |
| نظام تسجيل دخول مكتوب بالغلط | Supabase Auth هو مصدر الهوية الوحيد | `server/src/lib/auth.js` |
| توكن مسروق/ملغي يفضل شغال | كل طلب بيتحقق عند Supabase (`getUser`) مش بفك JWT محلي | `auth.js` |
| مستخدم يرفع دوره | صلاحية على مستوى العمود: `role` مش قابل للتعديل | `0002_rls.sql` |
| مستخدم يشوف بيانات غيره | RLS على 13 جدول + فحص في الـ API | `0002_rls.sql` + كل route |
| IDOR (`/submissions/<id>` بتاع حد تاني) | فحص ملكية/مدرب/أدمن، ورد **404** مش 403 | `routes/submissions.js` |
| تصعيد لدور أعلى في التسجيل | الدور مش في السكيما أصلًا؛ السيرفر بيكتب `student`، والترقية من الأدمن بس | `lib/validate.js` + `lib/registration.js` |
| بروفايل مزور أثناء التسجيل | التريجر بيتجاهل `role` في الميتاداتا ويحط `student` دايمًا (كان أي حد بـ anon key يعمل حساب coach بـ signUp مباشر) | `0001_schema.sql` |
| طالب يعمل فريق بنفسه كمدرب ويضيف أي حد | `teams_insert_own` بتشترط `is_coach()`، و`coaches_user()` بتشترط دور المدرب، ومفيش أي كتابة على `team_members` من العميل | `0002_rls.sql` |
| قراءة الحل المرجعي من غير ما تحل | سياسة `problem_solutions_select_solved` بتشترط تسليم `accepted` لنفس المستخدم | `0002_rls.sql` |

**إزاي تتأكد:** `cd supabase/tests && npm test` → 43 اختبار، منهم 5 عن
تصعيد الصلاحيات والوصول لصفوف الغير.

---

## 3) حماية المدخلات

| التهديد | الحماية | المكان |
| --- | --- | --- |
| SQL Injection | مفيش SQL نصي أصلًا — كل الاستعلامات عبر supabase-js (parameterized) | `server/src/**` |
| XSS | React بيعمل escape + CSP `default-src 'none'` + `frame-ancestors none` | `server/src/app.js` + `vercel.json` |
| Command Injection | مفيش أي `exec` بمدخل مستخدم؛ `spawn` بيتنادى بأراي ثابتة (docker + args) | `judge/server.mjs` |
| كود خبيث | بيتنفذ جوه الحاوية بس | البند 1 |
| رفع ملفات | مفيش رفع ملفات في الـ API خالص | — |
| مدخلات ضخمة | `express.json({ limit: '96kb' })` + حد الكود 64KB + حد التستات 256KB | `app.js` + `validate.js` |
| محارف تحكم / بايت صفري | `cleanText()` + رفض `\u0000` | `lib/sanitize.js` + `validate.js` |

---

## 4) إساءة الاستخدام (Rate limiting)

| الحد | القيمة | المكان |
| --- | --- | --- |
| التسليم | 10 / دقيقة لكل مستخدم | `lib/rateLimit.js` |
| محاولات الدخول | 5 فاشلة → قفل 15 دقيقة (لكل إيميل + IP) | `lib/rateLimit.js` |
| محاولات الدخول لكل إيميل | تأخير تدريجي بعد 5 (لحد 5 ثواني)، من غير قفل كامل عشان مهاجم ما يقفلش حساب الضحية | `lib/rateLimit.js` → `EmailThrottle` |
| التسجيل | 5 حسابات في الساعة لكل IP + تأكيد إيميل إجباري | `lib/rateLimit.js` + `routes/auth.js` |
| حد عام | 120 / دقيقة لكل IP | `app.js` |
| طابور التصحيح | 200 طلب، تزامن 2 | `judge/worker.js` |
| حجم الطلب | 96KB | `app.js` |

**إزاي تتأكد:**

```bash
cd server && npm run pentest -- --base http://localhost:8787 --token <TOKEN> --problem <UUID>
```

---

## 5) رؤوس الحماية و CORS

| الرأس | القيمة | المكان |
| --- | --- | --- |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` | `app.js` |
| `Strict-Transport-Security` | سنة، includeSubDomains، preload | `app.js` |
| `X-Content-Type-Options` | `nosniff` | `app.js` |
| `X-Frame-Options` | `DENY` | `app.js` |
| `Referrer-Policy` | `no-referrer` | `app.js` |
| CORS | الدومين بتاع الواجهة بس، بدون `*` وبدون credentials | `app.js` |
| CSP للواجهة (Vercel) | `default-src 'self'` + `frame-ancestors 'none'` + `X-Frame-Options: DENY` | `vercel.json` |
| HTTPS | الطلبات غير المشفرة بترفض في الإنتاج | `app.js` |

**إزاي تتأكد:** `curl -sI https://<api>/healthz | grep -i -E 'content-security|x-frame|strict-transport'`
أو أداة زي securityheaders.com.

---

## 6) الأسرار

- كل المفاتيح في متغيرات بيئة. `.env` في `.gitignore` من أول commit، و`.env.example` فيه أسماء بدون قيم.
- الـ `config.js` بيرفض يبدأ لو `SERVICE_ROLE_KEY == ANON_KEY` (أشهر غلطة نسخ ولصق).
- اللوج بيمر على `redact()` اللي بيمسح `password`, `token`, `authorization`, `code` قبل الكتابة.
- التروكن اللي بين الـ API والـ judge بيتم توليده بـ `openssl rand -hex 32` على السيرفر.

```bash
git log -p --all -S 'service_role' | head    # للتأكد إن مفيش مفتاح دخل الريبو
```

---

## 7) سلسلة التوريد

```bash
cd server && npm audit        # 0 vulnerabilities
cd supabase/tests && npm audit
```

الاعتماديات: `express`, `helmet`, `cors`, `express-rate-limit`, `zod`, `@supabase/supabase-js`, `dotenv`.
الـ `zod` كان فيه تحذير عالي الخطورة في الإصدار 3، فاترقّى لـ 4.6.7.

---

## 8) التسجيل والمراقبة

| الحدث | بيتسجل فين |
| --- | --- |
| كل طلب | `http.request` (method, path, status, duration, ip, user_id, request_id) |
| تسليم جديد | `submission.created` + صف في `audit_log` |
| نتيجة التصحيح | `submission.judged` (backend, verdict, tests) |
| محاولة دخول فاشلة | `auth.login_failed` + `audit_log` |
| قفل حساب | `security.auth.bruteforce_suspected` |
| تخطي حد | `security.ratelimit.exceeded` |
| محاولة IDOR | `security.submission.idor_attempt` |
| مراجعة من برة الفريق | `security.review.outsider_attempt` |
| فشل الـ judge | `judge.backend_failed` + `judge.fallback_used` |
| رد runner غير موثوق (تزوير/قتل) | `judge.reply_rejected` + `security.judge.integrity_failure` |
| محاولة إرسال تستات مخفية لـ Piston | `judge.piston_blocked` |

كل الأحداث دي بتخرج JSON في سطر واحد، ولو `ALERT_WEBHOOK_URL` متحدد
بيتبعت تنبيه على Slack/Discord.

---

## 9) حماية البيانات

- الاتصال بـ Supabase TLS دايمًا.
- مفتاحان منفصلان: `anon` للفرونت إند، `service_role` للسيرفر بس.
- RLS كخط دفاع تاني بعد فحص الـ API.
- كود الطالب بيتخزن في `submissions.code` (مش في اللوج)، والتستات المخفية
  في `problem_tests` ومقفولة على العميل.

---

## 10) كشف الغش والتشابه

`server/src/similarity/` — بصمات k-gram (Winnowing) على التوكنز الحرفية
والمطبَّعة + شكل الأقواس + منحنى العمق. النتيجة صف في `submission_similarity`
بيتقري للأدمن/مدرب صاحب التسليم بس.

---

## 11) خطة الاستجابة أثناء التحكيم

لو اللجنة لقيت ثغرة:

1. متجيبش سيرة إنك مش عارف — قول "إحنا عارفين، وده الإصلاح".
2. أوقف الـ endpoint المتأثر (`JUDGE_BACKEND=piston` + تعطيل المسار لو لازم).
3. وثّق في `docs/security.md` (القسم ده) بنفس التنسيق: التاريخ، الثغرة، الإصلاح، الاختبار اللي بيمنع رجوعها.

**مسار الإيقاف السريع:**

```bash
# وقف التصحيح مؤقتًا (المنصة تفضل شغالة، التسليمات تترفض)
export JUDGE_BACKEND=piston
# أو وقف الخدمة خالص
systemctl stop icpc-judge
```

---

## 12) قائمة التحقق قبل اللجنة

| البند | الحالة | الدليل |
| --- | --- | --- |
| تنفيذ الكود معزول بالكامل | ✅ الإعدادات + ⚠️ تأكيد على السيرفر | `judge/server.mjs`, `smoke-test.sh` |
| RLS على كل جدول بدون استثناء | ✅ | `0002_rls.sql` + 43 اختبار |
| كل endpoint بيفحص الهوية والصلاحية | ✅ | `requireAuth` على كل مسار حسّاس |
| اختبار IDOR يدوي | ✅ | `pentest.mjs` + `rls.test.mjs` |
| مفيش مفتاح في الكود أو تاريخ git | ✅ | `.env` متجاهل + `config.js` بيرفض |
| Rate limiting شغال ومتجرب | ✅ | `rateLimit.js` + `pentest.mjs` + `client-ip.test.mjs` |
| Security headers | ✅ | `app.js` |
| npm audit بدون ثغرات عالية | ✅ | 0 vulnerabilities |
| Logging شغال | ✅ | JSON logs + `audit_log` |
| Plagiarism detection شغال قبل النتائج | ✅ | `similarity/` + `similarity:report` |
| محاولة اختراق ذاتية | ✅ | `npm run pentest` |

---

## 8 محاولات هجوم واقعية (وإيه اللي هيحصل)

| المحاولة | الرد |
| --- | --- |
| أبعت كود بيقرا `/etc/shadow` أو يحاول `curl` | بيقرا ملف الحاوية بس، ومفيش شبكة → `runtime_error` |
| أبعت `fork bomb` | `--pids-limit 64` + `RLIMIT_NPROC` → العملية بتفشل |
| أبعت كود بيطبع 10 جيجا | `RLIMIT_FSIZE` 8MB → `runtime_error` |
| أعدّل `verdict` من الـ devtools | `submissions` مالهاش insert/update للعميل → `42501` |
| أفتح `/api/submissions/<id>` بتاع حد تاني | فحص ملكية → `404` |
| أعمل 100 تسليم في دقيقة | `429` بعد 10 |
| أخمّن باسورد 100 مرة | قفل بعد 5 محاولات (نفس الإيميل + IP) |
| أحقن `<script>` في اسم أو تعليق | بيتخزن نص، React بيعمله escape، وCSP بتمنع أي سكربت |

---

## 13) بعد مراجعة الاختراق على PR #1 (7 ديسمبر 2026)

مراجعة هجومية على الفرع `feat/backend-security` لقيت 6 ثغرات حقيقية (اتنفذت
بالفعل، مش نظرية). دي كل واحدة وإصلاحها والاختبار اللي بيمنع رجوعها:

| # | الثغرة | الإصلاح | الاختبار |
| --- | --- | --- | --- |
| 1 | كود الطالب يزوّر نتيجة التصحيح (نفس uid الـ runner → يكتب على `/proc/<pid>/fd/1` ويقتله) | فصل مستخدم الطفل (setuid لـ 65534) + `PR_SET_DUMPABLE=0` + HMAC لكل job + قبول بس مع exit 0 | `server/test/judge-integrity.test.mjs` + `judge/poc/poc-judge-forgery.py` |
| 2 | أي طالب يعمل فريق كمدرب ويضيف أي حد → يقرا كود كل المنافسين وتقارير التشابه | `is_coach()` في `teams_insert_own`، دور في `coaches_user()`، وسحب كل كتابة `team_members` من `authenticated` | `supabase/tests/rls.test.mjs` + `poc-rls-escalation.mjs` |
| 3 | تجاوز حدود المعدل وقفل الدخول بـ `X-Forwarded-For` | `clientIp()` بقت `req.ip` مع `trust proxy` مضبوط + عدّاد على الإيميل | `server/test/client-ip.test.mjs` |
| 4 | قراءة الحل المرجعي لأي مسألة منشورة من غير حل | `problem_solutions_select_solved` بتشترط `accepted` | `rls.test.mjs` + `poc-rls-escalation.mjs` |
| 5 | تعطيل الـ judge + تسريب التستات المخفية لـ Piston | سقف وقت كلي، قتل الحاوية عند سحب الطلب، وقفل Piston على التستات المخفية | `judge-integrity.test.mjs` |
| 6 | تسجيل بدون تأكيد إيميل + بدون حد + دور من العميل + كشف الإيميلات المسجلة | `email_confirm: false`، حد على `/register`، الدور من السيرفر، ورد واحد لكل الحالات | `server/test/registration.test.mjs` |

كمان: `/healthz` بقى `{ok}` للعامة والتفاصيل خلف توكن، و`vercel.json` بقى فيه CSP
و`X-Frame-Options: DENY`، والتسليم مابقاش يفضل `pending` لو الطابور مليان.

**إزاي تعيد التجربة:**

```bash
cd server && npm test                      # 244 اختبار
cd supabase/tests && npm test              # 43 اختبار RLS
cd supabase/tests && node poc-rls-escalation.mjs
cd judge/poc && python3 poc-judge-forgery.py
```

---

## 14) بعد المراجعة التانية (Hyv، 8 ديسمبر 2026)

مراجعة تانية على `main` لقيت 6 حاجات، وكلها اتصلحت في برانش واحد:

| # | المشكلة | الإصلاح | الاختبار |
| --- | --- | --- | --- |
| 1 | كود الطالب بيتبعت لـ Piston لو الـ judge وقع (fallback) | الـ fallback مقفول افتراضيًا: `planBackends` ما بترجّعش `piston` غير بإعداد صريح، والخطأ بقى `judge_unavailable`؛ ولما يتفتح بيتسجل ويبقى بميزانية (`PISTON_MAX_CALLS` / `PISTON_WINDOW_MS`) | `server/test/judge-fallback.test.mjs` (بيثبت إن مفيش أي طلب خارجي افتراضيًا) |
| 2 | حاوية الـ judge بتشتغل root ومحتاجة `SETUID`/`SETGID` | `--user 65534:65534`، شيل الـ `--cap-add`، و`USER` في الصور. الأعلام بقت في `judge/dockerArgs.mjs` | `server/test/judge-docker-args.test.mjs` — **محتاج تحقق على بيئة Docker** (بناء الصور + `smoke-test.sh`) |
| 3 | أي مستخدم يشترك في مسابقة مش بتاعته أو يشوف بيانات فريق تانية | `lib/contestAccess.js`: المسابقة الخاصة لصاحبها/فريقه/الأدمن بس، والتسليم بيتفحص، والـ scoreboard بيعرض الفرق المشاركة بس | `server/test/contest-access.test.mjs` |
| 4 | الـ feed بيوري النتايج أثناء الـ freeze | الـ feed والـ scoreboard بيسألوا نفس `freezeCutoff` | `server/test/contest-feed.test.mjs` |
| 5 | خصم التلميحات بيتخطى (العميل بيبعت `hint_level`) | التلميحات بتتفتح واحدة واحدة من السيرفر (`POST /api/problems/:slug/hints`) وبتتسجل في `audit_log`، والتسليم بيقرا المستوى من السجل مش من الـ body | `server/test/hint-access.test.mjs` |
| 6 | بيانات دخول ديمو مكتوبة في كود المتصفح | اتشالت من `Login.jsx`؛ وضع الديمو بقى زرار لوحده من غير أي بيانات اعتماد | فحص الـ bundle بعد `npm run build` (مفيش `demo1234` ولا الإيميل) |

---

## حدود معروفة (بنقولها قبل ما حد يسأل)

1. **قفل الدخول بقى في قاعدة البيانات** — `login_attempts` + `login_lockouts`
   ودوال `login_attempt` / `login_check` / `login_reset`، فعدّاد المحاولات واحد
   على كل النسخ (Vercel serverless). اللي بيفضل: أي حد يقدر يكلم مشروع Supabase
   مباشرة من غير ما يعدي على الـ API، فالقفل بيحمي المسار الرسمي بس؛ الحل
   الكامل WAF على مستوى المشروع.
2. **Piston العام** — بقى مقفول افتراضيًا (`JUDGE_FALLBACK_TO_PISTON=0`)، والتستات
   المخفية مش بتعدي له إلا بمفتاح `PISTON_ALLOW_HIDDEN_TESTS=1` صريح. في وضع
   `JUDGE_BACKEND=piston` التسليمات اللي فيها تستات مخفية بتفشل بـ internal_error.
3. **تأكيد إعدادات Docker على السيرفر الفعلي** لسه محتاج تشغيل `smoke-test.sh`
   مرة واحدة على الـ VPS (الكود جاهز، التنفيذ على جهاز الهاكاثون). الحاوية بقت
   بمستخدم غير root — محتاج تأكيد إن الصور بتشتغل كده على Docker الحقيقي (الكود
   والاختبارات جاهزة، التجربة نفسها على الـ VPS).
4. **كود الطالب بيقدر يقتل الـ runner** (نفس المستخدم جوه الحاوية) — أسوأ حالة
   تسليم فاشل بـ `internal_error`، مش نتيجة مزوّرة (التوقيع + `PR_SET_DUMPABLE`).
   لو عايز فصل مستخدمين كامل، ده يحتاج `SETUID` تاني ويرجّع الحاوية لـ root.
4. **حدود المعدل بقت في قاعدة البيانات** — جدول `rate_limit_hits` ودوال
   `rate_limit_hit` / `rate_limit_peek` / `rate_limit_clear`، والمخزن متوصّل
   بـ express-rate-limit (`server/src/lib/rateLimit.js`). الافتراضي
   `RATE_LIMIT_STORE=db`؛ لو الداتابيز وقعت بيرجع للذاكرة، يعني الحد بيخف
   والموقع بيفضل شغال (fail open للحد مش للخدمة).
5. **الكومبايلر مش محدود بـ RLIMIT_AS** — قوالب C++ تقيلة تقدر تطلع
   `compilation_error` بدل ما تقتل الحاوية على الأغلب، لكن مش مضمونة 100%.

---

## 15) بعد مراجعة الـ API الحقيقي (9 ديسمبر 2026)

فحص أسود (black-box) على `https://icpc-hub-api.vercel.app` لقى إن أخطاء
قراءة جسم الطلب كانت بتطلع 500 برسالة المكتبة الداخلية:

| # | المشكلة | الدليل قبل الإصلاح | الإصلاح | الاختبار |
| --- | --- | --- | --- | --- |
| 1 | JSON مكسور = `500 internal_error` ونص `Expected property name or '}' in JSON at position 1` للعميل | `curl -X POST -H 'content-type: application/json' -d '{' /api/auth/login` | `classifyError()` في `lib/errors.js`: `entity.parse.failed` → `400 invalid_json` برسالة عربية، ومن غير أي نص من المكتبة | `test/errors.test.mjs` + `test/http-errors.test.mjs` |
| 2 | جسم أكبر من 96KB = `500` ونص `request entity too large` | نفس النداء بجسم 200KB | `entity.too.large` → `413 payload_too_large` | نفس الملفين |
| 3 | خطأ قبل ميدلوير الـ request-id كان بيرد من غير `request_id` | الرد 500 كان من غير `request_id` خالص | `req.id` بقى بيتحدد في أول ميدلوير في `app.js`، و`errorHandler` بيولّد واحد لو مش موجود | `test/http-errors.test.mjs` (بيتحقق من الهيدر والجسم) |
| 4 | أي خطأ مش `ApiError` كان بيتحوّل 500 حتى لو حالته 4xx | — | `classifyError()` بيحترم `status` في نطاق 4xx ويرجّع رسالة عامة آمنة (من غير نص المكتبة) | `test/errors.test.mjs` |

**إزاي تتأكد:**

```bash
cd server && npm test                    # 231 اختبار
curl -s -o - -w '\n%{http_code}\n' -X POST -H 'content-type: application/json' -d '{' https://icpc-hub-api.vercel.app/api/auth/login
# لازم: 400 {"error":{"code":"invalid_json",...}}
```

---

## 16) سياسة الكاش وحدود المسارات الحسّاسة (9 ديسمبر 2026)

| # | المشكلة | الإصلاح | الاختبار |
| --- | --- | --- | --- |
| 1 | ردود المستخدمين المسجّلين (وفيها ردود `/api/auth/login` اللي فيها `access_token` و`refresh_token`) كانت بتطلع بـ `Cache-Control` الافتراضي من Vercel (`public, max-age=0, must-revalidate`) — يعني كاش وسيط مسموح له يخزّنها | `lib/cache.js`: `noStoreForUsers` بعد `optionalAuth`، و`markNoStore` على كل `/api/auth/*`، مع `Vary: Authorization, Origin` | `test/cache-headers.test.mjs` |
| 2 | `POST /api/reviews` من غير أي حد استخدام — أي مستخدم يقدر يكتب مراجعات بلا سقف | `reviewLimiter`: 20 مراجعة/ساعة لكل مستخدم | نفس الملف (وبيتأكد إن الميدلوير مركّب على المسار) |
| 3 | `POST /api/teams` و`/join` و`/leave` من غير حد — لفة على الفرق بتكتب في الداتابيز بلا سقف | `teamActionLimiter`: 15 عملية/ساعة لكل مستخدم | نفس الملف |
| 4 | رد 429 كان بيقول مدة الانتظار في الجسم بس — مفيش `Retry-After` قياسي، فأي عميل أو وسيط بيعيد المحاولة فورًا | `errorHandler` بيحط `Retry-After` بالثواني (تقريب لأعلى) لأي 429 معاه `retry_after_ms` | `test/errors.test.mjs` |

**إزاي تتأكد:**

```bash
cd server && npm test
curl -sI -X POST -H 'content-type: application/json' -d '{"email":"a@b.c","password":"x"}' \
  https://icpc-hub-api.vercel.app/api/auth/login | grep -i cache-control
# لازم: cache-control: no-store, no-cache, must-revalidate, private
```
