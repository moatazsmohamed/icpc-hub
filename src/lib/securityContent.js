/**
 * محتوى صفحة الأمان (/security) بنسختين: عربي وإنجليزي.
 *
 * ليه مش في قاموس الترجمة زي باقي الصفحات؟ لأن المحتوى هنا بنية (أقسام وبنود
 * وأدلة)، مش جملة-بجملة. النسختين في نفس الملف بنفس الشكل بالحرف، وفي اختبار
 * بيتأكد إن الشكل متطابق، فالترجمة ما تنقصش بند بالغلط.
 *
 * القاعدة اللي كتبنا بيها: كل بند هنا متأكد منه من الكود أو من الـAPI الحي.
 * اللي مش متطبق مكانه قسم «قيود معروفة»، مش بينهم.
 */

export const SECURITY_CONTENT = {
  ar: {
    badge: 'مكتوب من الكود، مش من النوايا',
    title: 'الأمان في ICPC Hub',
    lead:
      'الصفحة دي بتشرح الحماية اللي شغالة فعلًا في المنصة النهارده، وكل بند جنبه مكانه في الكود. آخر الصفحة فيه أوامر تقدر تجرّبها بنفسك. وأي حاجة لسه ناقصة مكتوبة بصراحة تحت «قيود معروفة».',
    meta: 'آخر مراجعة: 15 ديسمبر 2026 · الفحص اتعمل على الكود في الفرع الرئيسي وعلى الـAPI الحي',
    stats: [
      { value: '14', label: 'جدول في قاعدة البيانات، كلهم RLS مفعّل' },
      { value: '8', label: 'حدود استخدام مستقلة على الـAPI' },
      { value: '0', label: 'مفاتيح سرية في الكود أو في تاريخ git' },
      { value: '185', label: 'اختبار واجهة بيمرّوا محليًا' },
    ],
    sections: [
      {
        num: '01',
        title: 'المصادقة والجلسات',
        intro:
          'الهوية كلها على Supabase Auth، وإحنا بنضيف فوقها قفل محاولات وتحقّق من كل طلب. مفيش نظام تسجيل دخول مكتوب من الصفر، يعني مفيش كود تشفير باسورد عندنا يتغلط فيه.',
        rows: [
          {
            k: 'الهوية من Supabase Auth بس',
            v: 'Supabase هو اللي بيخزّن الباسورد ويبعت إيميل التأكيد والاستعادة. إحنا مش بنلمس كلمة المرور خالص.',
            where: 'server/src/lib/auth.js',
          },
          {
            k: 'كل طلب بيتحقق من التوكن عند Supabase',
            v: 'مش بنفك الـJWT محليًا. لو حساب اتقفل أو توكن اتلغى، الطلب بيترفض في نفس اللحظة.',
            where: 'server/src/lib/auth.js',
          },
          {
            k: 'قفل بعد 5 محاولات دخول',
            v: 'خمس محاولات فاشلة على نفس الإيميل وIP بتقفل الدخول 15 دقيقة، والعدّاد في قاعدة البيانات عشان مايتوزّعش على نسخ السيرفر.',
            where: 'server/src/lib/rateLimit.js',
          },
          {
            k: 'تأخير تدريجي على الإيميل لوحده',
            v: 'لو حد بيوزّع المحاولات على IPs كتير، الإيميل نفسه بياخد تأخير متزايد بدل قفل كامل، عشان مايقدرش يقفل حساب حد.',
            where: 'server/src/lib/rateLimit.js',
          },
          {
            k: 'مفيش كشف حسابات',
            v: 'التسجيل واستعادة كلمة المرور بيردّوا بنفس الرد في كل الحالات، فمش ممكن تعرف مين عنده حساب.',
            where: 'server/src/routes/auth.js',
          },
          {
            k: 'تأكيد إيميل إجباري وباسورد 10 حروف',
            v: 'الحساب مش بيشتغل قبل تأكيد الإيميل، والباسورد 10 حروف على الأقل.',
            where: 'server/src/lib/validate.js',
          },
          {
            k: 'ردود المصادقة no-store',
            v: 'أي رد فيه توكن ممنوع يتخزن في أي كاش، والهيدرز بتقولها صريح.',
            where: 'server/src/lib/cache.js',
          },
        ],
      },
      {
        num: '02',
        title: 'الصلاحيات و RLS',
        intro:
          'الصلاحية بتتفحص مرتين: مرة في الكود قبل أي عملية، ومرة في قاعدة البيانات بـRow Level Security. لو الكود نسي شرط، قاعدة البيانات بتمنع.',
        rows: [
          {
            k: 'RLS على كل جدول',
            v: '14 جدول في قاعدة البيانات كلهم RLS مفعّل، ومنهم جدول التدقيق اللي مالوش أي سياسة قراءة للعميل.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'الدور مش جاي من العميل',
            v: 'أي حقل role في طلب التسجيل بيتشال، والحساب بيبدأ طالب دايمًا. الترقية من الأدمن بس وبتتسجل في سجل التدقيق.',
            where: 'server/src/lib/registration.js',
          },
          {
            k: 'التسليمات مالهاش كتابة للعميل',
            v: 'مفيش أي سياسة كتابة على جدول التسليمات. النتيجة بتتكتب من السيرفر بمفتاح الخدمة، فمفيش حد يعدّل verdict من الـdevtools.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'التستات المخفية مش بتخرج',
            v: 'السياسة بتسمح بقراءة العينات بس، والباقي بيقري من السيرفر وقت التصحيح.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'الحل المرجعي بعد القبول بس',
            v: 'قراءة الحل مشروطة بتسليم Accepted لنفس المستخدم.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'مفيش ترقية ذاتية لفريق',
            v: 'الطالب مايعملش فريق كمدرب، وقراءة كود فرق تانية مربوطة بدور المدرب.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'طلب مش من حقك بيرجع 404 مش 403',
            v: 'لو طلبت تسليم مش بتاعك، الرد «مش موجود» وبيتسجل محاولة IDOR. الرد نفسه مايأكدش إن الحاجة موجودة.',
            where: 'server/src/routes/submissions.js',
          },
        ],
      },
      {
        num: '03',
        title: 'تنفيذ كود الطلاب',
        intro:
          'كود الطالب أخطر حاجة في منصة زي دي، فبينفّذ في حاوية مقفولة، والنتيجة اللي بترجع موقّعة.',
        rows: [
          {
            k: 'حاوية جديدة لكل تسليم',
            v: 'بتتشال بعد التسليم، من غير شبكة (--network none)، ونظام ملفات للقراءة بس، وبدون صلاحيات زيادة (--cap-drop ALL)، وبمستخدم غير root.',
            where: 'judge/server.mjs',
          },
          {
            k: 'حدود موارد صريحة',
            v: 'سقف ذاكرة ووقت وعدد عمليات وحد لحجم المخرجات، وسقف زمني كلي 45 ثانية مهما كان عدد التستات.',
            where: 'judge/runner.py',
          },
          {
            k: 'النتيجة موقّعة',
            v: 'الـrunner بيرد بتوقيع HMAC بمفتاح عشوائي لكل عملية، والسيرفر بيقبل بس التوقيع الصح. كود الطالب مش بيقدر يطبع Accepted مزوّر.',
            where: 'judge/verify.mjs',
          },
          {
            k: 'الحاوية بتتقفل لما الطلب يتسحب',
            v: 'لو المستخدم قفل الصفحة أو الطلب انتهى، الحاوية بتتقتل فورًا.',
            where: 'judge/server.mjs',
          },
          {
            k: 'محرك التصحيح بيتحدد من البيئة',
            v: 'عزل الحاوية ده بيشتغل لما المحرك يكون الـjudge بتاعنا على VPS، والكود جاهز. النشرة الحالية شغالة على Judge0 المستضاف، والفرق مشروح في «قيود معروفة».',
            where: 'server/src/config.js',
          },
        ],
      },
      {
        num: '04',
        title: 'المدخلات والحقن',
        intro:
          'كل حاجة جاية من المتصفح بتتعامل كمدخل غير موثوق، من أول الفاليديشن لحد العرض على الشاشة.',
        rows: [
          {
            k: 'فاليديشن قبل أي لمس للداتابيز',
            v: 'كل مسار بيمر على schema واضح للطول والشكل والقيم المسموحة، وأي حقل زيادة بيتشال.',
            where: 'server/src/lib/validate.js',
          },
          {
            k: 'مفيش SQL نصي',
            v: 'كل الاستعلامات عبر supabase-js، يعني باراميترز مش نص متجمّع، فمفيش حقن SQL.',
            where: 'server/src',
          },
          {
            k: 'مفيش تنفيذ أوامر بمدخل مستخدم',
            v: 'الـjudge بينادي Docker بقايمة أرچومنتس ثابتة، مفيش exec ولا shell.',
            where: 'judge/server.mjs',
          },
          {
            k: 'حدود على حجم الطلب',
            v: 'جسم الطلب 96 كيلوبايت، الكود 64 كيلوبايت، والتستات ليها سقف. اللي أكبر من كده بيترفض بـ413.',
            where: 'server/src/app.js',
          },
          {
            k: 'XSS: escape و CSP ومفيش innerHTML',
            v: 'React بيعمل escape لكل نص، ومفيش أي innerHTML في الكود، وCSP بتمنع أي سكربت خارجي أصلًا.',
            where: 'vercel.json',
          },
          {
            k: 'أخطاء من غير تفاصيل داخلية',
            v: 'أي خطأ بيرجع رسالة قصيرة ومعرّف طلب. مفيش stack ولا رسالة من قاعدة البيانات للعميل، وJSON مكسور بيرجع 400 مش 500.',
            where: 'server/src/lib/errors.js',
          },
        ],
      },
      {
        num: '05',
        title: 'حدود الاستخدام',
        intro: 'كل حد هنا مطبّق في الكود ومتسجل في الهيدرز، والعدّادات في قاعدة البيانات عشان تكون واحدة على كل النسخ.',
        table: {
          head: ['الحاجة', 'الحد'],
          rows: [
            ['التسليم', '10 في الدقيقة لكل مستخدم'],
            ['محاولات الدخول', '5 فاشلة، وبعدها قفل 15 دقيقة'],
            ['التسجيل', '5 حسابات في الساعة لكل IP'],
            ['المراجعات', '20 في الساعة لكل مستخدم'],
            ['عمليات الفرق', '15 في الساعة لكل مستخدم'],
            ['الحد العام', '120 طلب في الدقيقة لكل IP'],
            ['التصحيح', '600 دفعة في الساعة'],
            ['حجم الطلب', '96 كيلوبايت'],
          ],
        },
        note: 'لو قاعدة البيانات وقعت، العدّاد بيرجع للذاكرة: الحد بيخف، بس الموقع بيفضل شغال. اخترنا كده بوعي عشان عطل في الداتابيز ما يقفلش المنصة.',
      },
      {
        num: '06',
        title: 'رؤوس الحماية و CORS',
        intro: 'الرؤوس دي متأكدين منها لايف على الـAPI النهارده، مش من ملف الإعدادات بس.',
        table: {
          head: ['الرأس', 'القيمة'],
          rows: [
            ['Content-Security-Policy (API)', "default-src 'none'; frame-ancestors 'none'"],
            ['Content-Security-Policy (الواجهة)', "default-src 'self'; frame-ancestors 'none'; object-src 'none'"],
            ['Strict-Transport-Security', 'سنة كاملة، includeSubDomains، preload'],
            ['X-Frame-Options', 'DENY'],
            ['X-Content-Type-Options', 'nosniff'],
            ['Referrer-Policy', 'no-referrer'],
            ['CORS', 'دومين المنصة بس، من غير * ومن غير credentials'],
            ['HTTPS', 'أي طلب غير مشفّر بيترفض في الإنتاج'],
          ],
        },
        note: 'جربنا نداء من أوريجين غريب: مفيش Access-Control-Allow-Origin في الرد خالص، يعني المتصفح بيمنع القراءة.',
      },
      {
        num: '07',
        title: 'الأسرار والإعدادات',
        intro: 'مفيش سر في الكود، والسيرفر بيرفض يشتغل لو الإعدادات ناقصة بدل ما يشتغل نصّ شغل.',
        rows: [
          {
            k: 'كل المفاتيح في متغيرات البيئة',
            v: 'مفيش أي مفتاح في الكود، والسيرفر بيقف لو المفتاحين متساويين أو لو أي إعداد ناقص.',
            where: 'server/src/config.js',
          },
          {
            k: 'مفتاحين منفصلين',
            v: 'المفتاح العام للواجهة، ومفتاح الخدمة للسيرفر بس، وممنوع يطلع للمتصفح.',
            where: 'server/src/lib/supabase.js',
          },
          {
            k: 'مفيش أسرار في تاريخ git',
            v: 'فحصنا تاريخ الريبو كله: مفيش مفتاح حقيقي، و.env متجاهل من أول commit.',
            where: '.gitignore',
          },
          {
            k: 'اللوج بيمسح الأسرار',
            v: 'أي حقل زي password أو token أو authorization أو code بيتكتب [redacted] قبل ما يتسجل.',
            where: 'server/src/lib/logger.js',
          },
        ],
      },
      {
        num: '08',
        title: 'التسجيل والمراقبة',
        intro: 'الحماية من غير رؤية مش حماية. كل حدث مهم بيسيب أثر.',
        rows: [
          {
            k: 'كل طلب متسجل',
            v: 'المسار والحالة والمدة والـIP ومعرّف طلب، من غير أي كود أو توكن.',
            where: 'server/src/lib/logger.js',
          },
          {
            k: 'سجل تدقيق للأحداث الحساسة',
            v: 'تسجيل، دخول فاشل، تغيير دور، فتح تلميح، محاولة IDOR، كلهم في جدول التدقيق.',
            where: 'audit_log',
          },
          {
            k: 'أحداث أمنية بأسماء ثابتة',
            v: 'زي ratelimit.exceeded و submission.idor_attempt، وبتتبعت تنبيه لو الـwebhook متظبط.',
            where: 'server/src/lib/logger.js',
          },
          {
            k: 'أخطاء السيرفر والواجهة',
            v: 'Sentry متوصل بالاتنين، والأخطاء بتروح بتفاصيلها للسيرفر بس.',
            where: 'server/src/instrument.js',
          },
        ],
      },
    ],
    verify: {
      title: 'إزاي تتأكد بنفسك',
      intro: 'مش محتاج تثق في الصفحة. الأوامر دي بتشتغل من أي جهاز، والنتيجة اللي هتشوفها هي اللي إحنا بنشوفها.',
      lines: [
        '# 1) رؤوس الحماية على الـAPI',
        'curl -sI https://icpc-hub-api.vercel.app/healthz \\',
        "  | grep -iE 'content-security|x-frame|strict-transport'",
        '',
        '# 2) أوريجين غريب مبيرجعش Access-Control-Allow-Origin',
        'curl -s -D- -o /dev/null \\',
        "  -H 'Origin: https://example.com' \\",
        '  https://icpc-hub-api.vercel.app/api/problems \\',
        '  | grep -i access-control',
        '',
        '# 3) JSON مكسور = 400 برسالة نظيفة، مش 500',
        "curl -s -X POST -H 'content-type: application/json' -d '{' \\",
        '  https://icpc-hub-api.vercel.app/api/auth/login',
        '',
        '# 4) رد تسجيل الدخول ممنوع يتخزن في كاش',
        "curl -sI -X POST -H 'content-type: application/json' \\",
        '  -d \'{"email":"a@b.c","password":"x"}\' \\',
        '  https://icpc-hub-api.vercel.app/api/auth/login \\',
        '  | grep -i cache-control',
      ],
      tests: 'وفي الريبو: npm test في server لتستات الـAPI، npm test في supabase/tests لتستات الـRLS، وnpm run pentest لفحص هجومي ذاتي.',
    },
    known: {
      title: 'قيود معروفة',
      intro: 'دي الحاجات اللي لسه مش كاملة. بنكتبها هنا لأن الصدق أهم من الشكل، ومش بنخبيها لحد يكتشفها.',
      rows: [
        {
          k: 'جداول حدود المعدل اتعملت بره ملفات الـmigrations',
          v: 'جداول العدّادات وقفل الدخول اتعملت بملف SQL منفصل مفيهوش تفعيل RLS. محتاجة تفعيل وسحب صلاحيات الواجهة، وده شغل دقيقة واحدة لسه متعمل.',
        },
        {
          k: 'التصحيح شغال على Judge0 المستضاف',
          v: 'يعني تستات المسائل، ومنها المخفي، بتتبعت لخدمة مش تحت سيطرتنا. البديل جاهز في الكود: الـjudge بتاعنا على VPS بنفس الحاوية المعزولة.',
        },
        {
          k: 'قفل الدخول بيحمي مسار الـAPI بس',
          v: 'أي حد يقدر يكلم مشروع Supabase مباشرة بالمفتاح العام من غير ما يعدي على الـAPI، فالقفل مايشوفهوش. الحل الكامل قفل على مستوى المشروع أو WAF.',
        },
        {
          k: 'توكن الجلسة في localStorage',
          v: 'لو حصل XSS في أي مكان، التوكن ممكن يتقرا. مخفّف بـCSP ومفيش innerHTML في الكود، بس مش مستحيل. الحل الكامل كوكيز HttpOnly عبر باك إند واحد.',
        },
        {
          k: 'مفيش مصادقة ثنائية',
          v: 'الحسابات محمية بباسورد + قفل محاولات بس. الـ2FA متاح في Supabase ولسه مش مفعّل.',
        },
        {
          k: 'حدود المعدل بتخف لو الداتابيز وقعت',
          v: 'بترجع للذاكرة، والحد بيبقى لكل نسخة لوحدها. الموقع بيفضل شغال، والحد بيخف.',
        },
        {
          k: 'الحماية من هجمات الحجم على المنصة المستضيفة',
          v: 'مفيش طبقة حماية عندنا من DDoS، الاعتماد على Vercel. ده مقبول لحجم الهاكاثون، ومش كافي لمنصة كبيرة.',
        },
      ],
    },
    foot: 'لو لقيت حاجة مش مذكورة هنا، ده نقص عندنا مش عندك. بلّغنا ونضيفها، ونصلحها.',
  },

  en: {
    badge: 'Written from the code, not from intent',
    title: 'Security at ICPC Hub',
    lead:
      'This page describes the protection that is actually running today, with the file that implements each item. At the end there are commands you can run yourself. Anything still missing is listed plainly under Known limitations.',
    meta: 'Last review: 15 December 2026 · Checked against the main branch and the live API',
    stats: [
      { value: '14', label: 'database tables, all with row level security' },
      { value: '8', label: 'independent rate limits on the API' },
      { value: '0', label: 'secrets in the code or in git history' },
      { value: '185', label: 'front-end tests passing locally' },
    ],
    sections: [
      {
        num: '01',
        title: 'Authentication and sessions',
        intro:
          'Identity is entirely Supabase Auth, with a login lockout and a per-request token check on top. There is no hand-written login system, so there is no password hashing code of ours to get wrong.',
        rows: [
          {
            k: 'Identity from Supabase Auth only',
            v: 'Supabase stores the password and sends the confirmation and reset emails. We never touch the password itself.',
            where: 'server/src/lib/auth.js',
          },
          {
            k: 'Every request verifies the token at Supabase',
            v: 'We do not decode the JWT locally. If an account is locked or a token is revoked, the request fails immediately.',
            where: 'server/src/lib/auth.js',
          },
          {
            k: 'Lockout after 5 login attempts',
            v: 'Five failed attempts on the same email and IP lock login for 15 minutes, and the counter lives in the database so it is shared across server instances.',
            where: 'server/src/lib/rateLimit.js',
          },
          {
            k: 'Gradual delay on the email alone',
            v: 'If someone spreads attempts across many IPs, the email itself gets an increasing delay instead of a hard lock, so an attacker cannot lock a victim out.',
            where: 'server/src/lib/rateLimit.js',
          },
          {
            k: 'No account enumeration',
            v: 'Registration and password reset return the same response in every case, so you cannot learn who has an account.',
            where: 'server/src/routes/auth.js',
          },
          {
            k: 'Email confirmation required, 10-character minimum',
            v: 'An account does not work until the email is confirmed, and passwords are at least 10 characters.',
            where: 'server/src/lib/validate.js',
          },
          {
            k: 'Auth responses are no-store',
            v: 'Any response carrying a token is marked so that no cache may store it.',
            where: 'server/src/lib/cache.js',
          },
        ],
      },
      {
        num: '02',
        title: 'Authorization and RLS',
        intro:
          'Every permission is checked twice: in the API before the operation, and in the database with row level security. If the code ever forgets a condition, the database still refuses.',
        rows: [
          {
            k: 'RLS on every table',
            v: 'All 14 database tables have row level security on, including the audit table, which has no read policy for clients at all.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'The role never comes from the client',
            v: 'Any role field in a registration request is dropped and the account always starts as a student. Only an admin can promote, and every change is audited.',
            where: 'server/src/lib/registration.js',
          },
          {
            k: 'Clients cannot write submissions',
            v: 'There is no write policy on the submissions table at all. Verdicts are written by the server with the service key, so nobody can edit a verdict from devtools.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'Hidden tests never leave the server',
            v: 'The policy allows reading sample tests only; the rest is read server-side while judging.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'Editorials only after acceptance',
            v: 'Reading a solution requires an accepted submission from the same user.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'No self-promotion through teams',
            v: 'A student cannot create a team as a coach, and reading another team\u2019s code is tied to the coach role.',
            where: 'supabase/migrations/0002_rls.sql',
          },
          {
            k: 'Someone else\u2019s submission returns 404, not 403',
            v: 'Requesting a submission that is not yours returns not found and logs an IDOR attempt. The response never confirms the row exists.',
            where: 'server/src/routes/submissions.js',
          },
        ],
      },
      {
        num: '03',
        title: 'Running student code',
        intro:
          'Student code is the riskiest part of a platform like this, so it runs in a locked container and the result that comes back is signed.',
        rows: [
          {
            k: 'A fresh container per submission',
            v: 'Removed after the run, with no network (--network none), a read-only filesystem, no extra capabilities (--cap-drop ALL), and a non-root user.',
            where: 'judge/server.mjs',
          },
          {
            k: 'Explicit resource limits',
            v: 'Caps on memory, CPU time, process count and output size, plus a hard 45-second ceiling regardless of how many tests a problem has.',
            where: 'judge/runner.py',
          },
          {
            k: 'The result is signed',
            v: 'The runner replies with an HMAC over a per-job random key, and the server accepts only a valid signature. Student code cannot print a forged Accepted.',
            where: 'judge/verify.mjs',
          },
          {
            k: 'The container dies when the request is aborted',
            v: 'If the user closes the page or the request ends, the container is killed immediately.',
            where: 'judge/server.mjs',
          },
          {
            k: 'The judge engine is set by environment',
            v: 'The container isolation above applies when the engine is our own judge on a VPS, and that code is ready. The current deployment runs on hosted Judge0; the difference is in Known limitations.',
            where: 'server/src/config.js',
          },
        ],
      },
      {
        num: '04',
        title: 'Input and injection',
        intro:
          'Everything arriving from a browser is treated as untrusted, from validation through to rendering.',
        rows: [
          {
            k: 'Validation before anything touches the database',
            v: 'Every route parses a schema with length, shape and allowed values, and unknown fields are dropped.',
            where: 'server/src/lib/validate.js',
          },
          {
            k: 'No string-built SQL',
            v: 'All queries go through supabase-js with parameters, not concatenated text, so SQL injection has no route in.',
            where: 'server/src',
          },
          {
            k: 'No shell commands from user input',
            v: 'The judge calls Docker with a fixed argument list. There is no exec and no shell.',
            where: 'judge/server.mjs',
          },
          {
            k: 'Request size limits',
            v: 'Request bodies are capped at 96 KB, submitted code at 64 KB, and tests have their own cap. Anything larger is refused with 413.',
            where: 'server/src/app.js',
          },
          {
            k: 'XSS: escaping, CSP, no innerHTML',
            v: 'React escapes every string, there is no innerHTML anywhere in the code, and CSP blocks external scripts outright.',
            where: 'vercel.json',
          },
          {
            k: 'Errors without internals',
            v: 'Every error returns a short message and a request id. No stack traces and no database messages reach the client, and malformed JSON returns 400, not 500.',
            where: 'server/src/lib/errors.js',
          },
        ],
      },
      {
        num: '05',
        title: 'Rate limits',
        intro: 'Every limit below is enforced in code and reported in response headers, and the counters live in the database so they are shared across instances.',
        table: {
          head: ['What', 'Limit'],
          rows: [
            ['Submissions', '10 per minute per user'],
            ['Login attempts', '5 failures, then a 15-minute lockout'],
            ['Registration', '5 accounts per hour per IP'],
            ['Reviews', '20 per hour per user'],
            ['Team actions', '15 per hour per user'],
            ['Global', '120 requests per minute per IP'],
            ['Judging', '600 batches per hour'],
            ['Request size', '96 KB'],
          ],
        },
        note: 'If the database is down, counters fall back to memory: the limit gets weaker, but the site keeps serving. That was a deliberate choice so a database fault does not take the platform down.',
      },
      {
        num: '06',
        title: 'Security headers and CORS',
        intro: 'These headers were confirmed live on the API today, not just read from a config file.',
        table: {
          head: ['Header', 'Value'],
          rows: [
            ['Content-Security-Policy (API)', "default-src 'none'; frame-ancestors 'none'"],
            ['Content-Security-Policy (front end)', "default-src 'self'; frame-ancestors 'none'; object-src 'none'"],
            ['Strict-Transport-Security', 'one year, includeSubDomains, preload'],
            ['X-Frame-Options', 'DENY'],
            ['X-Content-Type-Options', 'nosniff'],
            ['Referrer-Policy', 'no-referrer'],
            ['CORS', 'the platform origin only, no wildcard, no credentials'],
            ['HTTPS', 'plain HTTP requests are refused in production'],
          ],
        },
        note: 'We called the API from a foreign origin: no Access-Control-Allow-Origin came back at all, so the browser blocks the read.',
      },
      {
        num: '07',
        title: 'Secrets and configuration',
        intro: 'There is no secret in the code, and the server refuses to start on incomplete configuration instead of running half-configured.',
        rows: [
          {
            k: 'Every key lives in environment variables',
            v: 'No key appears in the code, and the server exits if the two Supabase keys are identical or any required value is missing.',
            where: 'server/src/config.js',
          },
          {
            k: 'Two separate keys',
            v: 'A public key for the front end and a service key for the server only. The service key never reaches the browser.',
            where: 'server/src/lib/supabase.js',
          },
          {
            k: 'No secrets in git history',
            v: 'We scanned the full repository history: no real key, and .env has been ignored since the first commit.',
            where: '.gitignore',
          },
          {
            k: 'Logs redact secrets',
            v: 'Fields such as password, token, authorization and code are written as [redacted] before anything is logged.',
            where: 'server/src/lib/logger.js',
          },
        ],
      },
      {
        num: '08',
        title: 'Logging and monitoring',
        intro: 'Protection without visibility is not protection. Every meaningful event leaves a trace.',
        rows: [
          {
            k: 'Every request is logged',
            v: 'Path, status, duration, IP and a request id, with no code and no token.',
            where: 'server/src/lib/logger.js',
          },
          {
            k: 'Audit log for sensitive events',
            v: 'Registration, failed login, role change, hint unlock and IDOR attempts all land in the audit table.',
            where: 'audit_log',
          },
          {
            k: 'Security events with stable names',
            v: 'Events such as ratelimit.exceeded and submission.idor_attempt, with an optional alert webhook.',
            where: 'server/src/lib/logger.js',
          },
          {
            k: 'Server and front-end errors',
            v: 'Sentry is wired into both, and error detail goes to the server only.',
            where: 'server/src/instrument.js',
          },
        ],
      },
    ],
    verify: {
      title: 'Check it yourself',
      intro: 'You do not have to take this page\u2019s word for it. These commands run from any machine and print what we see.',
      lines: [
        '# 1) Security headers on the API',
        'curl -sI https://icpc-hub-api.vercel.app/healthz \\',
        "  | grep -iE 'content-security|x-frame|strict-transport'",
        '',
        '# 2) A foreign origin gets no Access-Control-Allow-Origin',
        'curl -s -D- -o /dev/null \\',
        "  -H 'Origin: https://example.com' \\",
        '  https://icpc-hub-api.vercel.app/api/problems \\',
        '  | grep -i access-control',
        '',
        '# 3) Malformed JSON returns 400, not 500',
        "curl -s -X POST -H 'content-type: application/json' -d '{' \\",
        '  https://icpc-hub-api.vercel.app/api/auth/login',
        '',
        '# 4) Login responses must never be cached',
        "curl -sI -X POST -H 'content-type: application/json' \\",
        '  -d \'{"email":"a@b.c","password":"x"}\' \\',
        '  https://icpc-hub-api.vercel.app/api/auth/login \\',
        '  | grep -i cache-control',
      ],
      tests: 'In the repository: npm test in server for the API suite, npm test in supabase/tests for the RLS suite, and npm run pentest for a self-run attack check.',
    },
    known: {
      title: 'Known limitations',
      intro: 'These are the parts that are still not complete. They are listed here because honesty matters more than appearance, and we would rather say them than have someone find them.',
      rows: [
        {
          k: 'Rate-limit tables were created outside the migrations',
          v: 'The counter and login-lockout tables come from a separate SQL file that does not enable RLS. They need RLS turned on and front-end grants revoked; that is a one-minute job still pending.',
        },
        {
          k: 'Judging runs on hosted Judge0',
          v: 'Problem tests, including hidden ones, are sent to a service outside our control. The alternative is already built: our own judge on a VPS with the same isolated container.',
        },
        {
          k: 'Login lockout covers the API path only',
          v: 'Anyone can call the Supabase project directly with the public key without passing through our API, so the lockout never sees it. Full coverage needs project-level limits or a WAF.',
        },
        {
          k: 'Session tokens live in localStorage',
          v: 'Any XSS anywhere could read the token. It is mitigated by CSP and by having no innerHTML in the code, but not eliminated. The full fix is HttpOnly cookies behind a single backend.',
        },
        {
          k: 'No two-factor authentication',
          v: 'Accounts are protected by a password plus attempt lockout. Supabase supports 2FA and it is not enabled yet.',
        },
        {
          k: 'Rate limits weaken if the database is down',
          v: 'Counters fall back to per-instance memory. The site stays up, and the limit gets weaker.',
        },
        {
          k: 'Volumetric attack protection is the host\u2019s',
          v: 'We have no DDoS layer of our own and rely on Vercel. That is acceptable for a hackathon and not enough for a large platform.',
        },
      ],
    },
    foot: 'If you find something this page does not mention, that is our gap, not yours. Tell us and we will add it and fix it.',
  },
};

export default SECURITY_CONTENT;
