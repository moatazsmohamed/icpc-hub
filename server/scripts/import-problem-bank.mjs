#!/usr/bin/env node
/**
 * استيراد بنك المسائل من ملف JSON واحد.
 *
 *   node scripts/import-problem-bank.mjs --file ../content/problems.json
 *   node scripts/import-problem-bank.mjs --file problems.json --dry-run
 *
 * الشكل المتوقع (نفس الشكل المتفق عليه مع كاتب بنك المسائل):
 *
 * {
 *   "problems": [
 *     {
 *       "slug": "power-grid",
 *       "code": "A",
 *       "title": "أقصر مسار في شبكة الكهرباء",
 *       "topic": "Graphs",
 *       "difficulty": "Medium",
 *       "statement_ar": "…",
 *       "input_format": "…",
 *       "output_format": "…",
 *       "constraints": ["2 ≤ N ≤ 100000"],
 *       "points": 300,
 *       "source": "ECPC 2024",
 *       "tags": ["Dijkstra"],
 *       "time_limit_ms": 2000,
 *       "memory_limit_mb": 256,
 *       "is_published": true,
 *       "tests": [
 *         {"input": "…", "expected_output": "…", "is_sample": true},
 *         {"input": "…", "expected_output": "…", "is_sample": false}
 *       ],
 *       "hints": [{"level": 1, "title": "…", "text": "…", "penalty_pct": 0}],
 *       "solutions": [{"language": "cpp", "code": "…", "is_published": false}]
 *     }
 *   ]
 * }
 *
 * الترقية بتعتمد على الـ slug: موجود؟ بيتحدّث + تستاته بتتبدل. مش موجود؟ بيتضاف.
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { supabaseAdmin } from '../src/lib/supabase.js';

const args = process.argv.slice(2);
const getArg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const file = getArg('file');
const dryRun = args.includes('--dry-run');

if (!file) {
  console.error('الاستخدام: node scripts/import-problem-bank.mjs --file <path.json> [--dry-run]');
  process.exit(1);
}

const testSchema = z.object({
  input: z.string().default(''),
  expected_output: z.string(),
  is_sample: z.boolean().default(false),
});

const problemSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{3,64}$/),
  code: z.string().regex(/^[A-Z]{1,3}$/).optional(),
  title: z.string().min(3).max(200),
  title_en: z.string().max(200).optional(),
  topic: z.string().min(2).max(40),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  statement_ar: z.string().min(10),
  input_format: z.string().optional(),
  output_format: z.string().optional(),
  constraints: z.array(z.string()).default([]),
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

const payload = z
  .object({ problems: z.array(problemSchema).min(1) })
  .safeParse(JSON.parse(readFileSync(file, 'utf8')));

if (!payload.success) {
  console.error('الملف فيه مشاكل:');
  for (const issue of payload.error.issues) {
    console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const problems = payload.data.problems;
console.log(`اتقرأ ${problems.length} مسألة من ${file}${dryRun ? ' (dry run — مفيش كتابة)' : ''}`);

let created = 0;
let updated = 0;

for (const problem of problems) {
  const { tests, hints, solutions, ...fields } = problem;

  const { data: existing } = await supabaseAdmin
    .from('problems')
    .select('id')
    .eq('slug', problem.slug)
    .maybeSingle();

  if (dryRun) {
    console.log(`  ${existing ? 'تحديث' : 'إضافة'} ${problem.slug} (${tests.length} تست، ${hints.length} تلميح)`);
    continue;
  }

  let problemId = existing?.id;
  if (problemId) {
    const { error } = await supabaseAdmin.from('problems').update(fields).eq('id', problemId);
    if (error) throw error;
    await supabaseAdmin.from('problem_tests').delete().eq('problem_id', problemId);
    updated += 1;
  } else {
    const { data, error } = await supabaseAdmin.from('problems').insert(fields).select('id').single();
    if (error) throw error;
    problemId = data.id;
    created += 1;
  }

  const { error: testsError } = await supabaseAdmin.from('problem_tests').insert(
    tests.map((t, index) => ({
      problem_id: problemId,
      ordinal: index + 1,
      input: t.input,
      expected_output: t.expected_output,
      is_sample: t.is_sample,
    })),
  );
  if (testsError) throw testsError;

  if (hints.length) {
    const { error } = await supabaseAdmin
      .from('problem_hints')
      .upsert(hints.map((h) => ({ ...h, problem_id: problemId })), { onConflict: 'problem_id,level' });
    if (error) throw error;
  }

  if (solutions.length) {
    const { error } = await supabaseAdmin
      .from('problem_solutions')
      .upsert(solutions.map((s) => ({ ...s, problem_id: problemId })), { onConflict: 'problem_id,language' });
    if (error) throw error;
  }

  console.log(`  ✅ ${problem.slug}`);
}

console.log(`\nتم: ${created} مسألة جديدة، ${updated} مسألة اتحدّثت.`);
