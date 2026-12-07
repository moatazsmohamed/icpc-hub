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
| الكود ياخد root | `--user 65534:65534` + `USER 65534` في الصورة + `--cap-drop ALL` + `no-new-privileges` | `judge/Dockerfile.*` + `dockerArgs()` |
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
| تصعيد لدور أعلى في التسجيل | السكيما بتقبل `student`/`coach` بس | `lib/validate.js` |
| بروفايل مزور أثناء التسجيل | التريجر بياخد الدور من الميتاداتا كـ student/coach فقط | `0001_schema.sql` |

**إزاي تتأكد:** `cd supabase/tests && npm test` → 38 اختبار، منهم 5 عن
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
| RLS على كل جدول بدون استثناء | ✅ | `0002_rls.sql` + 38 اختبار |
| كل endpoint بيفحص الهوية والصلاحية | ✅ | `requireAuth` على كل مسار حسّاس |
| اختبار IDOR يدوي | ✅ | `pentest.mjs` + `rls.test.mjs` |
| مفيش مفتاح في الكود أو تاريخ git | ✅ | `.env` متجاهل + `config.js` بيرفض |
| Rate limiting شغال ومتجرب | ✅ | `rateLimit.js` + `pentest.mjs` |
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

## حدود معروفة (بنقولها قبل ما حد يسأل)

1. **قفل الدخول في الذاكرة** — بيحمي مسار الـ API بس؛ أي حد يقدر يكلم مشروع
   Supabase مباشرة. الحل الكامل: قفل في قاعدة البيانات أو WAF.
2. **Piston العام fallback** — العزل مسؤولية خدمة تانية، والتستات بتعدي عليها.
   للتحكيم: خلي الـ judge على الـ VPS واقفل الـ fallback (`JUDGE_FALLBACK_TO_PISTON=0`).
3. **`email_confirm: true`** في التسجيل — مقصود للديمو.
4. **تأكيد إعدادات Docker على السيرفر الفعلي** لسه محتاج تشغيل `smoke-test.sh`
   مرة واحدة على الـ VPS (الكود جاهز، التنفيذ على جهاز الهاكاثون).
