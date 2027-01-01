/**
 * إعدادات السيرفر — كل حاجة من متغيرات البيئة، ومفيش أي قيمة سرية في الكود.
 * لو أي متغير ناقص أو غلط، السيرفر بيرفض يبدأ (fail fast) بدل ما يشتغل نصّ شغل.
 */
import 'dotenv/config';
import { z } from 'zod';

const bool = (def) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? def : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())));

const csv = (def) =>
  z
    .string()
    .default(def)
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));

/**
 * trust proxy بتاع Express — بيحدد مين الـ proxy الموثوق اللي كلامه عن IP
 * العميل بيتقبل. false = مفيش proxy (req.ip = عنوان الـ peer).
 * رقم = عدد الهوبات، أو قايمة CIDR/أسماء.
 */
const trustProxy = z
  .string()
  .optional()
  .transform((v) => {
    const raw = String(v ?? '').trim();
    if (!raw || ['0', 'false', 'no', 'off'].includes(raw.toLowerCase())) return false;
    if (/^\d+$/.test(raw)) return Number(raw);
    const list = raw.split(',').map((s) => s.trim()).filter(Boolean);
    return list.length ? list : false;
  });

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(8787),
    TRUST_PROXY: trustProxy,

    SUPABASE_URL: z.string().url(),
    SUPABASE_ANON_KEY: z.string().min(20),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),

    ALLOWED_ORIGINS: csv('http://localhost:5199'),

    // عنوان الموقع العام اللي لينكات استعادة كلمة المرور بترجع له.
    // لازم يطابق Site URL في إعدادات Supabase Auth.
    PUBLIC_SITE_URL: z.string().url().default('https://icpc-hub.vercel.app'),

    JUDGE_BACKEND: z.enum(['auto', 'docker', 'piston', 'judge0', 'none']).default('auto'),
    JUDGE_SERVICE_URL: z.string().url().default('http://127.0.0.1:2358'),
    JUDGE_SERVICE_TOKEN: z.string().min(16, 'توكن الـ judge service لازم 16 حرف على الأقل'),
    JUDGE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(60000),
    // الافتراضي false: أي فشل في الـ judge = judge_error واضح، ومفيش إرسال
    // تستات لأي خدمة برّه. حتى لو اتفتح، التستات المخفية مش بتعدي (شوف
    // judge/index.js → pistonAllowedFor).
    JUDGE_FALLBACK_TO_PISTON: bool(false),
    // مفتاح هروب صريح للأدمن بس: لو اتحط، التستات المخفية تروح Piston كمان.
    // معناه إن أسئلة المسابقة بتطلع لخدمة عامة — مش بيتفعّل إلا بقرار واعي.
    PISTON_ALLOW_HIDDEN_TESTS: bool(false),
    PISTON_URL: z.string().url().default('https://emkc.org/api/v2/piston'),
    PISTON_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(20000),
    // ميزانية استخدام Piston لما يتفتح: أقصى عدد نداءات في النافذة. بعدها
    // النداء مايتعملش (التسليم بيرجع judge_error) — عشان عطل في الـ VPS ما
    // يحوّلش كل التسليمات لخدمة عامة.
    PISTON_MAX_CALLS: z.coerce.number().int().min(1).max(10000).default(30),
    PISTON_WINDOW_MS: z.coerce.number().int().min(1000).max(24 * 60 * 60 * 1000).default(60 * 60 * 1000),

    // ---- Judge0 CE (مستضاف مجاني، من غير سيرفر) --------------------------
    // الأساسي لما مفيش VPS: ce.judge0.com بيرجّع verdict حقيقي ووقت وذاكرة.
    // نفس قواعد Piston: مفيش استخدام إلا بتفعيل صريح، والتستات المخفية مقفولة
    // إلا بمفتاح JUDGE0_ALLOW_HIDDEN_TESTS.
    JUDGE_FALLBACK_TO_JUDGE0: bool(false),
    JUDGE0_URL: z.string().url().default('https://ce.judge0.com'),
    // مفتاح اختياري: نسخ Judge0 اللي بتطلب X-Auth-Token (RapidAPI أو نسخة
    // مستضافة بنفسها). ce.judge0.com العام مش بيطلبه.
    JUDGE0_API_KEY: z.string().optional().or(z.literal('')),
    // SerpApi (بحث جوجل لمصادر المذاكرة). اختياري: من غيره الميزة بتختفي بهدوء.
    SERPAPI_KEY: z.string().min(10).optional().or(z.literal('')),
    // Browserless: التحقق من لينكات مصادر المذاكرة بمتصفح حقيقي. اختياري:
    // من غيره التحقق بيتخطى والكارت بيفضل شغال زي ما هو.
    BROWSERLESS_TOKEN: z.string().min(10).optional().or(z.literal('')),
    BROWSERLESS_URL: z.string().url().optional().or(z.literal('')),
    // سقف زمني لنداء واحد (الدفعة كلها بتستنى جوه النداء الواحد).
    JUDGE0_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(45000),
    // مفتاح هروب صريح: يبعت التستات المخفية لخدمة عامة. معناه إن أسئلة
    // المسابقة بتطلع لجهة مش تحت سيطرتنا — مش بيتفعّل إلا بقرار واعي.
    JUDGE0_ALLOW_HIDDEN_TESTS: bool(false),
    // ميزانية: أقصى عدد دفعات في النافذة. كل تسليم = دفعة واحدة مهما كان
    // عدد تستاته (الدفعة الواحدة بتاخد 20 تست).
    JUDGE0_MAX_CALLS: z.coerce.number().int().min(1).max(100000).default(600),
    JUDGE0_WINDOW_MS: z.coerce.number().int().min(1000).max(24 * 60 * 60 * 1000).default(60 * 60 * 1000),
    // تزامن طابور التصحيح: كام تسليم بيتصححوا في نفس اللحظة. ٢ كانت بتسقّف
    // المنصة عند ~٦٢ تسليم/دقيقة والقياس الحقيقي على ce.judge0.com طلّع
    // ٢٢٠/دقيقة بـ٨ متزامنين من غير أي 429، فالـ٦ أمان ومفيش داعي نبقى أبطأ
    // من المحرك نفسه. سقف ١٢ عشان مانغرقش خدمة عامة.
    JUDGE_CONCURRENCY: z.coerce.number().int().min(1).max(12).default(6),
    // Opt-in only after the queue migration and coordinated fleet cutover.
    JUDGE_QUEUE_MODE: z.enum(['legacy', 'postgres']).default('legacy'),
    JUDGE_WORKER_POLL_MS: z.coerce.number().int().min(250).max(60000).default(1000),
    JUDGE_WORKER_SHUTDOWN_MS: z.coerce.number().int().min(1000).max(300000).default(30000),
    // توكن قراءة تفاصيل /healthz (حالة الـ docker والطابور). الزائر بياخد {ok}.
    JUDGE_STATUS_TOKEN: z.string().min(16).optional().or(z.literal('')),

    // serverless (Vercel): ميزانية التصحيح جوه الطلب نفسه. أي تسليم عدّى
    // الميزانية بيفضل pending وبتاخده دالة الكنس. على سيرفر طويل العمر
    // القيمة دي مش مستعملة (الطابور شغال في الخلفية).
    JUDGE_INLINE_BUDGET_MS: z.coerce.number().int().min(1000).max(60000).default(20000),
    // توكن مسار الكنس /api/internal/judge/sweep. على Vercel بيبقى نفس قيمة
    // CRON_SECRET، لأن Vercel بيبعت Authorization: Bearer <CRON_SECRET>.
    JUDGE_SWEEP_TOKEN: z.string().min(16).optional().or(z.literal('')),

    SUBMISSION_RATE_LIMIT: z.coerce.number().int().min(1).max(120).default(10),
    SUBMISSION_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
    // حد عام لكل IP. ١٢٠ كانت كفاية لما كل واحد على خطه، بس الحد مفتاحه IP
    // والطلاب في قاعة واحدة (واي فاي واحد/NAT) بيشتركوا في نفس الـIP العام:
    // ٤٠ طالب × ~٧ طلبات/دقيقة (feed كل ١٠ ثانية) = ~٢٨٠ في الدقيقة، يعني
    // القاعة كلها كانت تاخد 429 في أول دقيقة من المسابقة. ٦٠٠ لسه حد حقيقي
    // (١٠ في الثانية) وبيغطي القاعة من غير ما نفتح الباب.
    GLOBAL_RATE_LIMIT: z.coerce.number().int().min(1).default(600),
    GLOBAL_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
    LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(50).default(5),
    LOGIN_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    LOGIN_LOCKOUT_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    // عدّاد على الإيميل لوحده (مهاجم بيوزّع المحاولات على IPs): تأخير تدريجي
    // بعد LOGIN_EMAIL_SOFT_LIMIT فشل، التأخير بيزيد لحد LOGIN_EMAIL_MAX_DELAY_MS (من غير قفل).
    LOGIN_EMAIL_SOFT_LIMIT: z.coerce.number().int().min(1).max(100).default(5),
    LOGIN_EMAIL_MAX_DELAY_MS: z.coerce.number().int().min(0).max(30000).default(5000),
    // فين بيتخزن عدّاد حدود الاستخدام: db = جدول في قاعدة البيانات (الافتراضي
    // عشان يبقى عدّاد واحد على كل النسخ)، memory = ذاكرة العملية (للتطوير).
    RATE_LIMIT_STORE: z.enum(['db', 'memory']).default('db'),
    // فين بتتخزن التحديات المباشرة: db = جدول duels (الافتراضي)، memory =
    // ذاكرة العملية. لو الجدول مش موجود بننزل للذاكرة تلقائيًا مع تحذير في
    // اللوج، فالميزة ما بتكسرش على بيئة لسه ما اشتغّلتش عليها الـ migration.
    DUEL_STORE: z.enum(['db', 'memory']).default('db'),
    // ٥ في الساعة لكل IP كانت بتخلي تسجيل ٤٠ طالب على واي فاي القاعة ياخد
    // ٨ ساعات. ٣٠ في الساعة لسه بتمنع التسجيل بالجملة (وباقي الطبقات شغالة:
    // إيميل فريد، حد عام، تأخير تدريجي على الدخول).
    REGISTER_RATE_LIMIT: z.coerce.number().int().min(1).max(100).default(30),
    REGISTER_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(60 * 60 * 1000),
    REFRESH_RATE_LIMIT: z.coerce.number().int().min(1).max(1000).default(120),
    REFRESH_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    MAX_CODE_BYTES: z.coerce.number().int().min(1024).max(1024 * 1024).default(65536),

    SIMILARITY_ENABLED: bool(true),
    SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(100).default(85),
    SIMILARITY_MIN_TEXT_SCORE: z.coerce.number().min(0).max(100).default(55),

    // مراجعة الكود بعد القبول — مقفولة افتراضيًا، والتحليل بيشتغل محليًا
    // على السيرفر (مفيش أي API مدفوع ولا مفتاح).
    AI_REVIEW_ENABLED: bool(false),

    // ---- المدرب الذكي بعد التسليم ----------------------------------------
    // rules = قواعد حتمية دايمًا شغالة. gemini/groq لو فيه مفتاح، وأي فشل
    // بيرجع للقواعد بهدوء. مفيش أي بيانات تستات بتتبعت للموديل.
    COACH_PROVIDER: z.enum(['rules', 'gemini', 'groq']).default('rules'),
    COACH_MODEL: z.string().optional().or(z.literal('')),
    GEMINI_API_KEY: z.string().min(8).optional().or(z.literal('')),
    GROQ_API_KEY: z.string().min(8).optional().or(z.literal('')),

    ALERT_WEBHOOK_URL: z.string().url().optional().or(z.literal('')),

    // ---- إيميلات المسابقات المجدولة ---------------------------------------
    // من غير EMAIL_PROVIDER + مفتاحه، الإرسال بيبقى في وضع جاف (dry run):
    // الرسالة بتتسجل ومبتتبعتش لحد. عشان التجربة تبقى على حساب معتز بس.
    EMAIL_PROVIDER: z.enum(['none', 'resend']).default('none'),
    RESEND_API_KEY: z.string().min(10).optional().or(z.literal('')),
    EMAIL_FROM: z.string().min(5).optional().or(z.literal('')),
    CONTEST_REMINDER_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
    // توكن مستقل لنداء الـcron بتاع المسابقات (مش نفس توكن الـsweep،
    // عشان تدوير واحد منهم ما يكسرش التاني).
    CONTEST_CRON_TOKEN: z.string().min(16).optional().or(z.literal('')),
    // المستلم الوحيد المسموح في وضع التجربة (إيميل معتز).
    CONTEST_TEST_RECIPIENT: z.string().email().optional().or(z.literal('')),

    // ---- Datadog (مونيتورنج الـAPI) ---------------------------------------
    // اختياري بالكامل: من غير DD_API_KEY الـreporter مقفول ومفيش أي نداء خارجي.
    // المتغيرات دي كانت مستخدمة في metricsMiddleware من غير ما تتعرّف هنا،
    // والـschema بيرمي أي مفتاح مش معرّف — يعني المونيتورنج كان مقفول في
    // الإنتاج مهما اتحط المفتاح في env، من غير أي رسالة.
    DD_API_KEY: z.string().min(10).optional().or(z.literal('')),
    DD_SITE: z
      .string()
      .regex(/^[a-z0-9.-]{3,80}$/i, 'DD_SITE لازم يكون دومين زي datadoghq.com')
      .optional()
      .or(z.literal('')),
    DD_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.1),

    // ---- Memgraph (جراف المعرفة) ------------------------------------------
    // اختياري بالكامل: من غير MEMGRAPH_URI الجراف بيتبني من Postgres زي ما هو.
    MEMGRAPH_URI: z.string().min(6).optional().or(z.literal('')),
    MEMGRAPH_USER: z.string().optional().or(z.literal('')),
    MEMGRAPH_PASSWORD: z.string().optional().or(z.literal('')),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.SUPABASE_SERVICE_ROLE_KEY === cfg.SUPABASE_ANON_KEY) {
      ctx.addIssue({
        code: 'custom',
        message: 'SERVICE_ROLE_KEY و ANON_KEY نفس القيمة — ده معناه إنك حطيت المفتاح الغلط',
      });
    }
    if (cfg.ALLOWED_ORIGINS.includes('*')) {
      ctx.addIssue({ code: 'custom', message: 'CORS بـ * ممنوع. حدد الدومين بالاسم.' });
    }
    if (cfg.NODE_ENV === 'production' && cfg.ALLOWED_ORIGINS.some((o) => o.includes('localhost'))) {
      ctx.addIssue({
        code: 'custom',
        message: 'في الإنتاج لازم ALLOWED_ORIGINS تكون دومين حقيقي، مش localhost',
      });
    }
    if (cfg.JUDGE_BACKEND === 'docker' && !cfg.JUDGE_SERVICE_TOKEN) {
      ctx.addIssue({ code: 'custom', message: 'JUDGE_BACKEND=docker محتاج JUDGE_SERVICE_TOKEN' });
    }
    if (cfg.NODE_ENV === 'production' && cfg.TRUST_PROXY === false) {
      ctx.addIssue({
        code: 'custom',
        message: 'في الإنتاج لازم TRUST_PROXY يتحدد (عدد هوبات الـ proxy) وإلا req.ip بيبقى عنوان الـ proxy لكل الناس',
      });
    }
    if (cfg.NODE_ENV === 'production' && cfg.JUDGE_FALLBACK_TO_PISTON && !cfg.PISTON_ALLOW_HIDDEN_TESTS) {
      ctx.addIssue({
        code: 'custom',
        message: 'JUDGE_FALLBACK_TO_PISTON في الإنتاج بلا فايدة: التستات المخفية مش بتعدي لـ Piston. سيبها 0.',
      });
    }
    // Judge0 هو المحرك الأساسي لما مفيش VPS. من غير مفتاح التستات المخفية
    // كل مسألة حقيقية (تستات مش عينة) هتترفض، يعني المنصة مش بتصحح حاجة.
    // عشان كده النشر في الإنتاج لازم يقررها صريح، مش بالغلط.
    if (cfg.NODE_ENV === 'production' && cfg.JUDGE_BACKEND === 'judge0' && !cfg.JUDGE0_ALLOW_HIDDEN_TESTS) {
      ctx.addIssue({
        code: 'custom',
        message:
          'JUDGE_BACKEND=judge0 في الإنتاج محتاج JUDGE0_ALLOW_HIDDEN_TESTS=1، وإلا كل مسألة بتستات مخفية هتترفض. القرار ده معناه إن تستات المسائل بتطلع لخدمة عامة.',
      });
    }
    if (cfg.NODE_ENV === 'production' && cfg.JUDGE_FALLBACK_TO_JUDGE0 && !cfg.JUDGE0_ALLOW_HIDDEN_TESTS) {
      ctx.addIssue({
        code: 'custom',
        message: 'JUDGE_FALLBACK_TO_JUDGE0 في الإنتاج بلا فايدة: التستات المخفية مش بتعدي لـ Judge0. سيبها 0.',
      });
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('إعدادات ناقصة أو غلط:');
  for (const issue of parsed.error.issues) {
    console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const config = Object.freeze(parsed.data);
export const isProd = config.NODE_ENV === 'production';
