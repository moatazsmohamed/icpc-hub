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
import { supabaseAdmin } from '../src/lib/supabase.js';
import { problemBankFileSchema } from '../src/lib/problemBank.js';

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

const payload = problemBankFileSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));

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
