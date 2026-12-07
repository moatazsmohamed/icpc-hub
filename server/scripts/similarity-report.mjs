#!/usr/bin/env node
/**
 * تقرير كشف التشابه لمسألة واحدة.
 *
 *   node scripts/similarity-report.mjs --problem power-grid
 *   node scripts/similarity-report.mjs --problem power-grid --json > report.json
 *
 * بيقرا التسليمات المقبولة من الداتابيز (مفتاح السيرفر) ويقارن كل زوج
 * بنفس اللغة، ويطبع الأزواج اللي عدّت الحد. الغرض: مراجعة بشرية قبل
 * إعلان نتائج أي مسابقة — مش عقوبة تلقائية.
 */
import { supabaseAdmin } from '../src/lib/supabase.js';
import { scanProblem } from '../src/similarity/scan.js';
import { config } from '../src/config.js';

const args = process.argv.slice(2);
const getArg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const slug = getArg('problem');
const asJson = args.includes('--json');

if (!slug) {
  console.error('الاستخدام: node scripts/similarity-report.mjs --problem <slug> [--json]');
  process.exit(1);
}

const { data: problem, error } = await supabaseAdmin
  .from('problems')
  .select('id, slug, title, topic')
  .eq('slug', slug)
  .maybeSingle();
if (error) throw error;
if (!problem) {
  console.error(`مفيش مسألة بالـ slug ده: ${slug}`);
  process.exit(1);
}

const pairs = await scanProblem(problem.id);

if (asJson) {
  console.log(JSON.stringify({ problem, threshold: config.SIMILARITY_THRESHOLD, pairs }, null, 2));
  process.exit(0);
}

console.log(`\nالمسألة: ${problem.title} (${problem.slug})`);
console.log(`الحد: نص ≥ ${config.SIMILARITY_THRESHOLD} أو بنية ≥ 97 مع نص ≥ 40\n`);

if (!pairs.length) {
  console.log('مفيش أي زوج عدّى الحد ✅');
  process.exit(0);
}

for (const pair of pairs) {
  console.log(`⚠️  ${pair.verdict.label}`);
  console.log(`   نص: ${pair.scores.text_score}  بنية: ${pair.scores.structure_score}  مجمّع: ${pair.scores.combined_score}`);
  console.log(`   تسليم أ: ${pair.a.id} (مستخدم ${pair.a.user_id})`);
  console.log(`   تسليم ب: ${pair.b.id} (مستخدم ${pair.b.user_id})\n`);
}

console.log(`الإجمالي: ${pairs.length} زوج محتاج مراجعة بشرية.`);
