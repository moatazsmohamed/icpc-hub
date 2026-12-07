# المعمارية وتدفق التسليم

ده المستند اللي بيجاوب على سؤالين: المنصة مبنية إزاي، وإيه اللي بيحصل بالظبط من لحظة ما الطالب يدوس «تسليم» لحد ما النتيجة ترجعله.

## نظرة عامة

```mermaid
graph LR
    subgraph Browser["المتصفح (React 18 + Vite)"]
        UI["7 صفحات RTL<br/>CodeMirror 6"]
        LIB["src/lib<br/>api · adapters · session · mode"]
        MOCK["src/data/mock.js<br/>بيانات احتياطية"]
    end

    subgraph API["الـ API (Node 20 + Express 4)"]
        ROUTES["routes<br/>auth · problems · submissions<br/>contests · teams · reviews"]
        WORKER["judge/worker.js<br/>طابور في الذاكرة"]
        SIM["similarity<br/>كشف التشابه"]
    end

    subgraph DB["Supabase"]
        PG[("Postgres<br/>+ RLS")]
        AUTH["Auth<br/>إيميل وباسورد"]
    end

    subgraph JUDGE["محرك التصحيح"]
        DOCKER["judge service<br/>Docker sandbox على VPS"]
        PISTON["Piston العام<br/>fallback"]
    end

    UI --> LIB
    LIB -->|"fetch + Bearer token"| ROUTES
    LIB -.->|"API مش متاح"| MOCK
    ROUTES --> AUTH
    ROUTES -->|"service_role"| PG
    ROUTES --> WORKER
    WORKER --> DOCKER
    WORKER -.->|"VPS واقع"| PISTON
    ROUTES --> SIM
    SIM --> PG
```

الواجهة مالهاش أي مفتاح ولا اتصال مباشر بقاعدة البيانات. كل الكتابة بتعدي على الـ API، والـ API بيكتب في Postgres بمفتاح `service_role` بعد ما يتأكد من الصلاحية.

## تدفق التسليم من الواجهة للـ judge

```mermaid
sequenceDiagram
    autonumber
    participant S as الطالب (المتصفح)
    participant A as API (Express)
    participant Q as الطابور (worker.js)
    participant J as judge service (Docker)
    participant D as Postgres

    S->>A: POST /api/submissions<br/>{problem_id, language, code, hint_level}
    A->>A: فاليديشن zod + rate limit (10/دقيقة)
    A->>D: قراءة المسألة والتستات (service_role)
    A->>D: إدخال صف submissions (verdict = pending)
    A-->>S: 202 {id, verdict: "pending"}
    A->>Q: دفع المهمة للطابور (تزامن 2)
    Q->>J: POST /run {code, language, tests, limits}
    J->>J: docker run --network none<br/>--read-only --cap-drop ALL
    J-->>Q: النتيجة (verdict, tests_passed, runtime, memory)
    Q->>D: تحديث الصف + حساب النقاط<br/>(خصم التلميحات من hint_level)
    Q->>D: لو مقبول: كشف تشابه مع آخر 50 تسليم
    loop كل 1.2 ثانية لحد 120 ثانية
        S->>A: GET /api/submissions/:id
        A->>D: قراءة الصف
        A-->>S: {verdict, points, tests_passed, test_summary}
    end
```

النقاط بتتحسب في السيرفر: `نقاط المسألة × (1 − مجموع خصم التلميحات لحد hint_level)`. العميل بيبعت `hint_level` بس، ومش بيبعت `points` ولا `verdict` (أي حقل زيادة بيتشال في الفاليديشن).

`test_summary` بيرجع تفاصيل العينات بس. التستات المخفية بتظهر «نجح/فشل» من غير أي بيانات منها.

## المصادقة والجلسة

```mermaid
sequenceDiagram
    participant S as المتصفح
    participant A as API
    participant U as Supabase Auth
    S->>A: POST /api/auth/login {email, password}
    A->>U: signInWithPassword
    U-->>A: access_token + refresh_token
    A-->>S: التوكنز (الواجهة بتحفظهم في sessionStorage)
    S->>A: أي طلب + Authorization: Bearer
    A->>U: getUser(token)
    Note over S,A: 401 معناها التوكن انتهى<br/>العميل بيجدد مرة واحدة ثم يعمل خروج
```

- التسجيل بيعمل حساب بدور `student` دايمًا، وتريجر `handle_new_user` مش بياخد الدور من الميتاداتا.
- الدور (`student` / `coach` / `admin`) مش قابل للتعديل من العميل: الصلاحية على مستوى العمود في Postgres.
- قفل الدخول بعد 5 محاولات فاشلة، وعدّاد منفصل على الإيميل نفسه ضد التخمين الموزّع على IPs.

## المحاكاة الحية

- التايمر من `start_time` و `end_time` الحقيقيين للمسابقة، مش عدّاد محلي في المتصفح.
- الترتيب بنمط ICPC: المسائل المحلولة أولًا، ثم مجموع الوقت، و+20 دقيقة جزاء لكل محاولة غلط قبل القبول، وتجميد آخر `freeze_minutes` من المسابقة.
- `/api/contests/:slug/feed` بيرجع آخر 20 تسليم (فريق، كود المسألة، النتيجة، الوقت) بدون أي كود طالب.
- الواجهة بتعمل poll كل 10 ثواني. الـ Realtime تحسين لاحق، مش شرط للديمو.

## النشر (الطوبولوجيا المقترحة)

| الجزء | فين | ملاحظات |
| --- | --- | --- |
| الواجهة | Vercel | `vercel.json` فيه SPA rewrites و security headers (CSP · X-Frame-Options · Permissions-Policy) |
| الـ API | أي بيئة بتشغل Node 20 | لازم يكون متاح للواجهة عبر HTTPS، و`ALLOWED_ORIGINS` فيها أصل الواجهة بالاسم |
| قاعدة البيانات | مشروع Supabase | الميجريشنز بالترتيب، و`pgcrypto` متاح لـ `gen_random_bytes` |
| محرك التصحيح | VPS بـ Docker | البورت 2358 على `127.0.0.1` بس، والوصول ليه بممر آمن (WireGuard أو SSH tunnel) |

قاعدة أساسية في الكود: السيرفر بيرفض يبدأ لو الإعدادات ناقصة أو غلط (fail fast)، وبيرفض `ALLOWED_ORIGINS=*`، وبيرفض `localhost` في الإنتاج.

## متغيرات البيئة

الأسماء بس، من غير أي قيم. القيم بتتكتب في `.env` محليًا أو في إعدادات الاستضافة، وعمرها ما بتتحط في git.

### الواجهة (ملف `.env` في جذر الريبو)

| المتغير | إجباري | الغرض |
| --- | --- | --- |
| `VITE_API_URL` | آه (أو الافتراضي) | عنوان الـ API. أي متغير بيبدأ بـ `VITE_` بيطلع في كود المتصفح، فممنوع فيه أي مفتاح |

### الـ API (ملف `.env` جوه `server/`)

| المتغير | إجباري | الغرض |
| --- | --- | --- |
| `SUPABASE_URL` | **إجباري** | عنوان مشروع Supabase |
| `SUPABASE_ANON_KEY` | **إجباري** | المفتاح العام، بيتحقق بيه من توكن المستخدم |
| `SUPABASE_SERVICE_ROLE_KEY` | **إجباري** | مفتاح السيرفر، بيتخطى RLS. عمره ما يروح للواجهة ولا للوج |
| `JUDGE_SERVICE_TOKEN` | **إجباري** | نفس توكن خدمة التصحيح (16 حرف على الأقل) |
| `NODE_ENV` | اختياري | `development` افتراضيًا، و`production` بيشدد الفحوصات |
| `PORT` | اختياري | 8787 افتراضيًا |
| `TRUST_PROXY` | اختياري | عدد هوبات الـ proxy أو قايمة CIDR. في الإنتاج لازم يتحدد |
| `ALLOWED_ORIGINS` | اختياري | أصول الـ CORS مفصولة بفواصل. ممنوع `*` |
| `JUDGE_BACKEND` | اختياري | `auto` (افتراضي) · `docker` · `piston` |
| `JUDGE_SERVICE_URL` | اختياري | عنوان خدمة التصحيح |
| `JUDGE_TIMEOUT_MS` | اختياري | أقصى وقت لتسليمة واحدة |
| `JUDGE_FALLBACK_TO_PISTON` | اختياري | الرجوع لـ Piston لو الـ VPS وقع. مقفول افتراضيًا |
| `PISTON_ALLOW_HIDDEN_TESTS` | اختياري | مفتاح صريح لإرسال التستات المخفية لخدمة عامة. مقفول افتراضيًا |
| `PISTON_URL` | اختياري | عنوان Piston |
| `PISTON_TIMEOUT_MS` | اختياري | مهلة Piston |
| `JUDGE_STATUS_TOKEN` | اختياري | توكن قراءة تفاصيل `/healthz` (حالة الـ docker والطابور) |
| `SUBMISSION_RATE_LIMIT` | اختياري | عدد التسليمات في النافذة (10 افتراضيًا) |
| `SUBMISSION_RATE_WINDOW_MS` | اختياري | طول النافذة |
| `GLOBAL_RATE_LIMIT` | اختياري | حد الطلبات العام |
| `GLOBAL_RATE_WINDOW_MS` | اختياري | طول نافذة الحد العام |
| `LOGIN_MAX_ATTEMPTS` | اختياري | محاولات الدخول قبل القفل |
| `LOGIN_WINDOW_MS` | اختياري | نافذة عدّ محاولات الدخول |
| `LOGIN_LOCKOUT_MS` | اختياري | مدة القفل |
| `LOGIN_EMAIL_SOFT_LIMIT` | اختياري | عدد المحاولات قبل التأخير التدريجي على نفس الإيميل |
| `LOGIN_EMAIL_HARD_LIMIT` | اختياري | عدد المحاولات قبل قفل الإيميل |
| `LOGIN_EMAIL_MAX_DELAY_MS` | اختياري | أقصى تأخير تدريجي |
| `REGISTER_RATE_LIMIT` | اختياري | عدد حسابات جديدة في الساعة لكل IP |
| `REGISTER_RATE_WINDOW_MS` | اختياري | نافذة حد التسجيل |
| `MAX_CODE_BYTES` | اختياري | أقصى حجم للكود في التسليمة |
| `SIMILARITY_ENABLED` | اختياري | تشغيل كشف التشابه بعد القبول |
| `SIMILARITY_THRESHOLD` | اختياري | حد التشابه النصي |
| `SIMILARITY_MIN_TEXT_SCORE` | اختياري | أقل درجة نصية لتصنيف «نفس البنية» |
| `AI_REVIEW_ENABLED` | اختياري | مراجعة الكود بعد القبول. مقفولة افتراضيًا |
| `ALERT_WEBHOOK_URL` | اختياري | webhook لتنبيه الأحداث المشبوهة |

### خدمة التصحيح (ملف `/etc/icpc-hub/judge.env` على الـ VPS)

| المتغير | الغرض |
| --- | --- |
| `JUDGE_TOKEN` | توكن الخدمة، لازم يطابق `JUDGE_SERVICE_TOKEN` عند الـ API |
| `PORT` · `HOST` | البورت والعنوان (الافتراضي `127.0.0.1`) |
| `MAX_CONCURRENCY` | عدد التسليمات المتزامنة |
| `MAX_QUEUE` | أقصى طول للطابور |
| `JUDGE_MAX_TOTAL_MS` | سقف مطلق لوقت التسليمة الواحدة |

## قرارات معمارية متعمدة

1. **خدمة التصحيح منفصلة عن الـ API.** اللي بيشغّل Docker بيملك صلاحية قريبة من root على الجهاز، فالخدمة دي مالهاش أي مفتاح Supabase ولا اتصال بالداتابيز: بتاخد كود وتستات وترجع نتيجة. لو اتاخدت، مفيش بيانات مستخدمين عليها.
2. **التسليم بيرجع `202` فورًا.** الكومبايل والتستات بياخدوا ثواني، والتزامن لازم يكون محدود (2) وإلا الـ VPS بيغرق. الواجهة بتعمل poll على `GET /api/submissions/:id`.
3. **`submissions` مالهاش `insert` policy.** التسليم بيتكتب من السيرفر بمفتاح `service_role` بس، لأن `verdict` لازم يتحدد من الـ judge مش من المتصفح.
4. **التلميحات والخصم في السيرفر.** العميل بيبعت `hint_level`، والسيرفر بيقرا `problem_hints` ويحسب النقاط.
5. **البيانات الحساسة في جداول منفصلة.** التستات المخفية والحلول المرجعية مش أعمدة جوه `problems`، عشان `select *` ما يسربهاش.
6. **الواجهة بتشتغل من غير API.** وضع الديمو بيخلي الديمو ما يقعش لو الشبكة أو السيرفر وقع، والشريط العلوي بيقول الحقيقة.

## أين تقرا أكثر

- [`backend.md`](backend.md): الـ API مسار بمسار، محرك التصحيح، كشف التشابه، استيراد بنك المسائل.
- [`frontend.md`](frontend.md): كل صفحة بتقرا من أنهي endpoint، وإزاي وضع الديمو بيشتغل.
- [`security.md`](security.md): كل بند أمني ومكانه في الكود.
- [`../supabase/README.md`](../supabase/README.md): الجداول وسياسات RLS.
- [`../judge/README.md`](../judge/README.md): تنصيب خدمة التصحيح على VPS.
- [`demo-script.md`](demo-script.md) · [`submission-checklist.md`](submission-checklist.md)
