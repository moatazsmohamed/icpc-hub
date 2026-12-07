/**
 * فاليديشن كل مدخل بيوصل للـ API — قبل أي لمس لقاعدة البيانات.
 * كل نص جاي من العميل هنا "مدخل غير موثوق" افتراضًا.
 */
import { z } from 'zod';
import { config } from '../config.js';
import { badRequest } from './errors.js';

const handle = z
  .string()
  .regex(/^[a-z0-9_]{3,32}$/, 'الـ handle بحروف إنجليزي صغيرة وأرقام و _ بس (3-32 حرف)');

export const registerSchema = z.object({
  email: z.string().email().max(200),
  password: z
    .string()
    .min(10, 'الباسورد 10 حروف على الأقل')
    .max(200)
    // مش بنمنع رموز معينة، بس بنمنع الفراغات والأسطر الجديدة
    .refine((v) => !/[\s]/.test(v), 'الباسورد مينفعش فيه مسافات'),
  name: z.string().trim().min(1).max(80),
  handle: handle.optional(),
  // الدور بييجي من اختيار المستخدم في التسجيل: طالب أو مدرب.
  // 'admin' مش في القايمة عن قصد: الترقية لـ admin من الداتابيز بس.
  role: z.enum(['student', 'coach'], 'الدور لازم يكون student أو coach').default('student'),
  university: z.string().trim().max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

export const refreshSchema = z.object({
  refresh_token: z.string().min(10).max(4096),
});

export const submissionSchema = z.object({
  problem_id: z.string().uuid(),
  contest_id: z.string().uuid().optional(),
  language: z.enum(['cpp', 'python', 'java']),
  // أعلى تلميح اتفتح. النقاط بتتحسب في السيرفر من problem_hints.penalty_pct،
  // فالعميل بيبعت رقم التلميح بس — مش النقاط.
  hint_level: z.coerce.number().int().min(0).max(5).default(0),
  code: z
    .string()
    .min(1, 'الكود فاضي')
    .max(config.MAX_CODE_BYTES, `الكود أكبر من ${config.MAX_CODE_BYTES} بايت`)
    // البايت الصفري بيكسر أدوات كتير وملوش لازمة في كود مصدري
    .refine((v) => !v.includes('\u0000'), 'الكود فيه بايت صفري'),
});

export const reviewSchema = z.object({
  submission_id: z.string().uuid(),
  comment: z.string().trim().min(1).max(2000),
  rating: z.coerce.number().int().min(1).max(5),
});

export const joinTeamSchema = z.object({
  invite_code: z.string().trim().min(4).max(64),
});

/** إنشاء فريق — للمدرب (أو الأدمن). نفس حدود جدول teams. */
export const createTeamSchema = z.strictObject({
  name: z.string().trim().min(2, 'اسم الفريق حرفين على الأقل').max(80),
  university: z.string().trim().max(120).optional(),
});

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});

export const problemFilterSchema = paginationSchema.extend({
  topic: z.string().trim().max(40).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  q: z.string().trim().max(100).optional(),
  solved: z.enum(['yes', 'no']).optional(),
});

/** بيحوّل نتيجة zod لخطأ 400 مفهوم، وبيشيل أي حقل مش في السكيما. */
export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw badRequest(
      'البيانات المرسلة فيها مشكلة',
      result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}
