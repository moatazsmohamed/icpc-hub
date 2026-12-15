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
  // الدور مش بييجي من العميل خالص: أي حقل role في الطلب بيتشال بالفاليديشن،
  // والحساب بيبدأ student دايمًا. الترقية لـ coach أو admin بأدمن بس
  // (PATCH /api/admin/users/:id/role) وبتتسجل في audit_log — محدش يرقّي نفسه.
  university: z.string().trim().max(120).optional(),
});

/** تغيير دور مستخدم — أدمن بس (الراوتر بيفرضه). */
export const adminUserRoleSchema = z.object({
  role: z.enum(['student', 'coach', 'admin'], 'الدور لازم يكون student أو coach أو admin'),
});

export const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

// نسيت كلمة المرور: نفس فاليديشن الإيميل، ومفيش أي كشف إن كان مسجّل ولا لأ.
export const forgotPasswordSchema = z.object({
  email: z.string().email().max(200),
});

// تعيين كلمة مرور جديدة برابط الاستعادة: نفس قواعد التسجيل بالحرف.
export const resetPasswordSchema = z.object({
  access_token: z.string().min(10).max(4096),
  refresh_token: z.string().min(10).max(4096),
  password: z
    .string()
    .min(10, 'الباسورد 10 حروف على الأقل')
    .max(200)
    .refine((v) => !/[\s]/.test(v), 'الباسورد مينفعش فيه مسافات'),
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

/** السماح للزمايل: boolean صريح، من غير أي حقول تانية. */
export const sharingSchema = z.strictObject({
  shared: z.boolean({ message: 'shared لازم يكون true أو false' }),
});

export const reviewSchema = z.object({
  submission_id: z.string().uuid(),
  comment: z.string().trim().min(1).max(2000),
  rating: z.coerce.number().int().min(1).max(5),
});

/** منشور في نقاش مسألة: سؤال (من غير parent_id) أو رد (بـ parent_id). */
export const postSchema = z.strictObject({
  problem_id: z.string().uuid(),
  parent_id: z.string().uuid().optional(),
  body: z.string().trim().min(2, 'النص قصير جدًا').max(4000, 'النص أطول من 4000 حرف'),
});

/** إعلان في لوحة المجتمع — للمدرب والأدمن بس. */
export const announcementSchema = z.strictObject({
  title: z.string().trim().min(3, 'العنوان قصير جدًا').max(140),
  body: z.string().trim().min(2, 'النص قصير جدًا').max(4000, 'النص أطول من 4000 حرف'),
});

/** تعديل منشور: النص دايمًا، والعنوان للإعلانات بس. */
export const postPatchSchema = z.strictObject({
  body: z.string().trim().min(2, 'النص قصير جدًا').max(4000, 'النص أطول من 4000 حرف'),
  title: z.string().trim().min(3, 'العنوان قصير جدًا').max(140).optional(),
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

/* ============ لوحة الإدارة ============ */

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'تاريخ غير صالح');

/**
 * تعديل مسألة من لوحة الإدارة.
 * strictObject: أي حقل مش هنا (id، slug، created_by…) بيترفض بخطأ 400 بدل ما
 * يتشال بصمت — عشان ما يبقاش فيه طريق لتغيير حاجة مش مقصودة.
 */
export const adminProblemPatchSchema = z.strictObject({
  title: z.string().trim().min(3).max(200).optional(),
  title_en: z.string().trim().max(200).nullable().optional(),
  topic: z.string().trim().min(2).max(40).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  statement_ar: z.string().min(10).max(20000).optional(),
  input_format: z.string().max(5000).nullable().optional(),
  output_format: z.string().max(5000).nullable().optional(),
  constraints: z.array(z.string().max(300)).max(40).optional(),
  points: z.coerce.number().int().min(0).max(10000).optional(),
  time_limit_ms: z.coerce.number().int().min(100).max(15000).optional(),
  memory_limit_mb: z.coerce.number().int().min(16).max(1024).optional(),
  is_published: z.boolean().optional(),
  source: z.string().trim().max(200).nullable().optional(),
  tags: z.array(z.string().max(40)).max(30).optional(),
});

const contestFields = {
  slug: z.string().trim().regex(/^[a-z0-9-]{3,64}$/, 'الـ slug بحروف إنجليزي صغيرة وأرقام و - بس (3-64)'),
  name: z.string().trim().min(3).max(200),
  start_time: isoDate,
  end_time: isoDate,
  freeze_minutes: z.coerce.number().int().min(0).max(1440),
  is_public: z.boolean(),
};

/** إنشاء مسابقة: كل الحقول مطلوبة ما عدا التجاهل الافتراضي للتجميد والخصوصية. */
export const adminContestSchema = z
  .strictObject({
    ...contestFields,
    freeze_minutes: contestFields.freeze_minutes.default(60),
    is_public: contestFields.is_public.default(false),
  })
  .refine((v) => Date.parse(v.end_time) > Date.parse(v.start_time), {
    message: 'وقت النهاية لازم يكون بعد وقت البداية',
    path: ['end_time'],
  });

/** تعديل مسابقة: أي مجموعة من الحقول، والـ slug مش بيتغيّر. */
export const adminContestPatchSchema = z
  .strictObject({
    name: contestFields.name.optional(),
    start_time: contestFields.start_time.optional(),
    end_time: contestFields.end_time.optional(),
    freeze_minutes: contestFields.freeze_minutes.optional(),
    is_public: contestFields.is_public.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'مفيش حاجة تتعدّل' });

/** ربط مسائل بمسابقة، بترتيبها (أول مسألة A). */
export const adminContestProblemsSchema = z.strictObject({
  problem_ids: z.array(z.string().uuid()).max(100),
});

/* ============ التحدي المباشر ============ */

/**
 * إنشاء تحدي: المسألة + المدة (3 دقايق لحد ساعة) + خصم اختياري بالـ handle.
 * strictObject: أي حقل زيادة (فايز، نتيجة، وقت بداية…) بيترفض 400 بدل ما
 * يتشال بصمت — الفايز بيتحدد في السيرفر من التسليمات، مش من الطلب.
 */
export const createDuelSchema = z.strictObject({
  problem_id: z.string().uuid(),
  duration_seconds: z.coerce.number().int().min(180).max(3600).optional(),
  opponent_handle: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,32}$/, 'الـ handle بحروف إنجليزي وأرقام و _ بس')
    .optional(),
});

/** قايمة التحديات: النطاق + العدد. */
export const duelListSchema = z.object({
  scope: z.enum(['open', 'active', 'mine', 'finished']).default('open'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/* ============ وضع الفريق ============ */

/**
 * إنشاء مسابقة داخلية للفريق.
 *
 * المدرب بيختار الاسم والبداية والمدة، والمسائل بترتيبها. النهاية بتتحسب
 * من المدة (مش وقت نهاية يكتبه)، لأن مسابقة داخلية بتبدأ وتخلص في نفس
 * الجلسة، و«ساعتين من البداية» أوضح من تاريخين لازم يتطابقوا.
 * strictObject: is_public و team_id و created_by مش من العميل خالص.
 */
export const teamContestSchema = z.strictObject({
  name: z.string().trim().min(3, 'اسم المسابقة 3 حروف على الأقل').max(80),
  start_time: isoDate,
  duration_minutes: z.coerce.number().int().min(10, 'المدة 10 دقايق على الأقل').max(300, 'المدة 5 ساعات كحد أقصى'),
  problem_ids: z
    .array(z.string().uuid())
    .min(1, 'اختار مسألة واحدة على الأقل')
    .max(12, 'مسابقة الفريق 12 مسألة كحد أقصى'),
});
