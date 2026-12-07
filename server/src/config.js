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

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(8787),
    TRUST_PROXY: bool(false),

    SUPABASE_URL: z.string().url(),
    SUPABASE_ANON_KEY: z.string().min(20),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),

    ALLOWED_ORIGINS: csv('http://localhost:5199'),

    JUDGE_BACKEND: z.enum(['auto', 'docker', 'piston']).default('auto'),
    JUDGE_SERVICE_URL: z.string().url().default('http://127.0.0.1:2358'),
    JUDGE_SERVICE_TOKEN: z.string().min(16, 'توكن الـ judge service لازم 16 حرف على الأقل'),
    JUDGE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(60000),
    JUDGE_FALLBACK_TO_PISTON: bool(true),
    PISTON_URL: z.string().url().default('https://emkc.org/api/v2/piston'),
    PISTON_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(20000),

    SUBMISSION_RATE_LIMIT: z.coerce.number().int().min(1).max(120).default(10),
    SUBMISSION_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
    GLOBAL_RATE_LIMIT: z.coerce.number().int().min(1).default(120),
    GLOBAL_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
    LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(50).default(5),
    LOGIN_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    LOGIN_LOCKOUT_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    MAX_CODE_BYTES: z.coerce.number().int().min(1024).max(1024 * 1024).default(65536),

    SIMILARITY_ENABLED: bool(true),
    SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(100).default(85),
    SIMILARITY_MIN_TEXT_SCORE: z.coerce.number().min(0).max(100).default(55),

    // مراجعة الكود بعد القبول — مقفولة افتراضيًا، والتحليل بيشتغل محليًا
    // على السيرفر (مفيش أي API مدفوع ولا مفتاح).
    AI_REVIEW_ENABLED: bool(false),

    ALERT_WEBHOOK_URL: z.string().url().optional().or(z.literal('')),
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
