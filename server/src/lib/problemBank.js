/**
 * سكيما ملف بنك المسائل — مشتركة بين سكريبت الاستيراد وسكريبت الدمج،
 * عشان الشكل يتحقق في مكان واحد ومفيش نسختين بيختلفوا.
 *
 * نفس الشكل اللي بيستورده import-problem-bank.mjs في الداتابيز.
 */
import { z } from 'zod';

export const testSchema = z.object({
  input: z.string().default(''),
  expected_output: z.string(),
  is_sample: z.boolean().default(false),
  explanation_ar: z.string().optional(),
  explanation_en: z.string().optional(),
});

export const problemSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{3,64}$/),
  code: z.string().regex(/^[A-Z]{1,3}$/).optional(),
  title: z.string().min(3).max(200),
  title_en: z.string().max(200).optional(),
  topic: z.string().min(2).max(40),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  statement_ar: z.string().min(10),
  // الترجمة الإنجليزية: كل حقل اختياري لوحده في السكيما، لكن المسألة إما
  // كلها إنجليزي أو لأ — tools/bank/bilingual.mjs هو اللي بيفرض ده.
  statement_en: z.string().min(10).optional(),
  input_format: z.string().optional(),
  input_format_en: z.string().min(1).optional(),
  output_format: z.string().optional(),
  output_format_en: z.string().min(1).optional(),
  constraints: z.array(z.string()).default([]),
  constraints_en: z.array(z.string()).optional(),
  points: z.number().int().min(0).max(10000).default(100),
  source: z.string().optional(),
  tags: z.array(z.string()).default([]),
  time_limit_ms: z.number().int().min(100).max(15000).default(2000),
  memory_limit_mb: z.number().int().min(16).max(1024).default(256),
  is_published: z.boolean().default(false),
  tests: z.array(testSchema).min(1),
  hints: z
    .array(
      z.object({
        level: z.number().int().min(1).max(5),
        title: z.string().min(1).max(120),
        text: z.string().min(10).max(4000),
        penalty_pct: z.number().int().min(0).max(100).default(0),
      }),
    )
    .default([]),
  solutions: z
    .array(
      z.object({
        language: z.enum(['cpp', 'python', 'java']),
        code: z.string().min(1),
        is_published: z.boolean().default(false),
      }),
    )
    .default([]),
});

export const problemBankFileSchema = z.object({ problems: z.array(problemSchema).min(1) });

/** تسميات التلميحات حسب المستوى — نفس الترتيب اللي في الواجهة. */
export const HINT_TITLES = {
  1: 'توجيه عام',
  2: 'أقرب للحل',
  3: 'شبه الحل',
  4: 'خطوة أخيرة',
  5: 'تفصيلة صغيرة',
};

/** خصم كل مستوى — المستوى الأول مجاني، وبعد كده بيزيد. */
export const HINT_PENALTY = { 1: 0, 2: 10, 3: 20, 4: 30, 5: 40 };

export const DIFFICULTY_MAP = {
  سهل: 'Easy',
  متوسط: 'Medium',
  صعب: 'Hard',
  Easy: 'Easy',
  Medium: 'Medium',
  Hard: 'Hard',
};
