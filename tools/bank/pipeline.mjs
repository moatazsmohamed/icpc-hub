#!/usr/bin/env node
import { timeLimitMsFor } from './timelimit.mjs';
import { bilingualIssues, hasAnyEnglish } from './bilingual.mjs';
import { bigintIssues } from './bigint.mjs';
/**
 * خط إنتاج بنك المسائل.
 *
 * الفكرة: المسائل بتتكتب كملفات JSON (دفعة = ملف)، والاسكريبت ده هو اللي
 * بيقرر هل تدخل البنك ولا لأ. مفيش أي مسألة بتتكتب في الداتابيز غير لما:
 *
 *   1) تكون كاملة: نص عربي، مدخلات/مخرجات، قيود، أمثلة، تلميحات، اختبارات.
 *   2) الحل المرجعي (solution) والحل الساذج المستقل (brute) يتفقوا على كل
 *      اختبار. الاتنين مكتوبين بطريقتين مختلفتين، فلو فيهم غلط الاتفاق
 *      بيبان مستحيل، والمسألة بتترفض.
 *   3) مخرجات الأمثلة تطابق اللي مكتوب في الملف بالظبط (اتحسبت بالإيد).
 *
 * الاستخدام:
 *   node pipeline.mjs --batch batches/batch-01.json          # جفاف: تحقق بس
 *   node pipeline.mjs --batch batches/batch-01.json --apply  # تحقق + إدخال ونشر
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// قرارات حدود Number/BigInt — أي مسألة قيودها بتسمح بقيمة أو بجواب أكبر من
// 2^53 لازم تكون مسجّلة هنا، وإلا الدفعة بتترفض قبل ما تتدخل البنك.
const BOUNDARY_FILE = new URL('./bigint-boundary.json', import.meta.url);
const bigintBoundary = JSON.parse(readFileSync(BOUNDARY_FILE, 'utf8'));

const TOPICS = [
  'Math', 'Greedy', 'DP', 'Graphs', 'Strings', 'Data Structures',
  'Binary Search', 'Number Theory', 'Bitmask',
];
const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const HINT_PENALTIES = [0, 10, 20];
const MIN_STATEMENT = 200;
const MIN_TESTS = 6;
const MIN_SAMPLES = 2;

const args = process.argv.slice(2);
const batchPath = args[args.indexOf('--batch') + 1];
const apply = args.includes('--apply');
// الدفعات القديمة اتكتبت عربي بس؛ الدفعة الجديدة لازم تكون بلغتين إلا لو
// اتعمل لها --allow-arabic-only بوعي.
const allowArabicOnly = args.includes('--allow-arabic-only');
if (!batchPath) {
  console.error('usage: node pipeline.mjs --batch <file.json> [--apply]');
  process.exit(2);
}

const problems = JSON.parse(readFileSync(batchPath, 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'bank-'));

function runSolution(source, input, name) {
  const file = join(dir, `${name}.cjs`);
  writeFileSync(file, source);
  try {
    // مهلة الساذج أطول من مهلة الحل المرجعي عن قصد: ده فحص وقت التوليد،
    // مش وقت التحكيم. الساذج بيتشغّل عشان نتأكد إنه *بيبطأ* على تستات الحد
    // الأقصى (وده اللي بيخلي الحل الساذج يفشل وقت التحكيم)، فلو قطعناه بدري
    // بنرفض مسألة سليمة. الحل المرجعي لازم يفضل سريع في كل الأحوال.
    return execFileSync(process.execPath, [file], { input, encoding: 'utf8', timeout: 8000 });
  } catch (err) {
    throw new Error(`solution crashed: ${(err.stderr || err.message).toString().slice(0, 200)}`);
  }
}

const norm = (s) => String(s).replace(/\r\n/g, '\n').trim();

function validate(p) {
  const problems = [];
  if (!/^[a-z0-9-]{3,64}$/.test(p.slug || '')) problems.push('slug غير صالح');
  for (const field of ['title', 'title_en', 'topic', 'difficulty', 'statement_ar', 'input_format', 'output_format']) {
    if (!p[field] || typeof p[field] !== 'string') problems.push(`ناقص ${field}`);
  }
  if (!TOPICS.includes(p.topic)) problems.push(`topic غير معروف: ${p.topic}`);
  if (!DIFFICULTIES.includes(p.difficulty)) problems.push(`difficulty غير معروفة: ${p.difficulty}`);
  if ((p.statement_ar || '').length < MIN_STATEMENT) problems.push('النص العربي قصير');
  if (!Array.isArray(p.constraints) || !p.constraints.length) problems.push('مفيش قيود');
  if (!Array.isArray(p.samples) || p.samples.length < MIN_SAMPLES) problems.push('أمثلة أقل من 2');
  if (!Array.isArray(p.tests) || p.tests.length < MIN_TESTS) problems.push(`اختبارات أقل من ${MIN_TESTS}`);
  if (!Array.isArray(p.hints) || p.hints.length !== 3) problems.push('التلميحات لازم 3');
  else if (!p.hints.every((h) => h.title && h.text)) problems.push('تلميح ناقص عنوان أو نص');
  if (!p.solution || !p.brute) problems.push('ناقص الحل المرجعي أو الساذج');
  // الترجمة: نص-نص ممنوع دايمًا، والدفعة الجديدة لازم تكون بلغتين كاملة.
  problems.push(...bilingualIssues(p));
  // حدود الأعداد: القيود اللي بتسمح بقيمة أكبر من 2^53 لازم تتحسب بـ BigInt
  // ويكون لها حالة حدّية في guard — وإلا الجواب بيتقرّب من غير ما حد ياخد باله.
  problems.push(...bigintIssues(p, bigintBoundary));
  if (!allowArabicOnly && !hasAnyEnglish(p)) problems.push('الترجمة الإنجليزية ناقصة');
  return problems;
}

const accepted = [];
const rejected = [];

for (const p of problems) {
  const problemsFound = validate(p);
  if (problemsFound.length) {
    rejected.push({ slug: p.slug, why: problemsFound.join('، ') });
    continue;
  }
  try {
    // كل اختبار: الحل المرجعي والحل الساذج لازم يتفقوا
    const tests = [];
    for (const [i, t] of p.tests.entries()) {
      const fast = norm(runSolution(p.solution, t.input, `${p.slug}-s${i}`));
      const slow = norm(runSolution(p.brute, t.input, `${p.slug}-b${i}`));
      if (fast !== slow) {
        throw new Error(`اختلاف بين الحل والساذج على اختبار ${i + 1}: ${fast.slice(0, 40)} ≠ ${slow.slice(0, 40)}`);
      }
      const sample = (p.samples ?? []).find((s) => s.input === t.input);
      tests.push({
        input: t.input,
        output: fast,
        is_sample: Boolean(t.is_sample),
        explanation_ar: sample?.explanation_ar ?? null,
        explanation_en: sample?.explanation_en ?? null,
      });
    }
    // الأمثلة لازم تطابق المكتوب بالإيد
    for (const s of p.samples) {
      const got = norm(runSolution(p.solution, s.input, `${p.slug}-sample`));
      if (got !== norm(s.output)) throw new Error(`مثال لا يطابق الحل: ${norm(s.output)} ≠ ${got}`);
    }
    const samplesInTests = tests.filter((t) => t.is_sample).length;
    if (samplesInTests < MIN_SAMPLES) throw new Error('الأمثلة لازم تكون جزء من الاختبارات بـ is_sample');
    accepted.push({ ...p, tests });
  } catch (err) {
    rejected.push({ slug: p.slug, why: err.message });
  }
}

console.log(JSON.stringify({
  batch: batchPath,
  submitted: problems.length,
  accepted: accepted.length,
  rejected: rejected.length,
  rejects: rejected,
  topics: accepted.reduce((acc, p) => ({ ...acc, [p.topic]: (acc[p.topic] ?? 0) + 1 }), {}),
}, null, 2));

if (!apply) {
  console.log('dry run: مفيش أي حاجة اتكتبت في الداتابيز (استخدم --apply).');
  process.exit(0);
}
// حماية: لو الـ slug موجود بالفعل في البنك، الإدخال هيفشل على مفتاح الاختبارات
// (on conflict do nothing بيخلي الصف القديم، والتستات بتتصادم). بنفحص قبل أي كتابة.
const connForCheck = process.env.BANK_PG_CONN;
if (apply && connForCheck && accepted.length) {
  const slugList = accepted.map((p) => `'${p.slug}'`).join(',');
  let existing = '';
  try {
    existing = execFileSync(
      'psql',
      [connForCheck, '-Atc', `select slug from problems where slug in (${slugList})`],
      { encoding: 'utf8' },
    ).trim();
  } catch (err) {
    console.error('مش قادر أتأكد من الـ slugs الموجودة:', String(err.message).slice(0, 200));
    process.exit(1);
  }
  if (existing) {
    const taken = existing.split('\n').filter(Boolean);
    console.error(`إدخال متوقف: الـ slugs دي موجودة بالفعل في البنك — ${taken.join(', ')}`);
    console.error('غيّر الـ slug أو استخدم slug جديد للمسألة، وبعدها أعد التشغيل.');
    process.exit(1);
  }
}

if (!accepted.length) {
  console.log('مفيش مسائل مقبولة، مفيش إدخال.');
  process.exit(0);
}

// ---------- الإدخال والنشر في معاملة واحدة ----------
const tag = (s) => {
  let t = 'q';
  while (s.includes(`$${t}$`)) t += 'x';
  return `$${t}$`;
};
const q = (v) => {
  if (v === null || v === undefined) return 'null';
  const s = String(v);
  return `${tag(s)}${s}${tag(s)}`;
};
const arr = (list) => `array[${list.map(q).join(',')}]::text[]`;

const lines = ['begin;'];
for (const p of accepted) {
  lines.push(`insert into problems (slug, code, title, title_en, topic, difficulty, statement_ar, statement_en, input_format, input_format_en, output_format, output_format_en, constraints, constraints_en, points, source, tags, time_limit_ms, memory_limit_mb, is_published)
values (${q(p.slug)}, ${q(p.code)}, ${q(p.title)}, ${q(p.title_en)}, ${q(p.topic)}, ${q(p.difficulty)}, ${q(p.statement_ar)}, ${q(p.statement_en ?? null)}, ${q(p.input_format)}, ${q(p.input_format_en ?? null)}, ${q(p.output_format)}, ${q(p.output_format_en ?? null)}, ${arr(p.constraints)}, ${p.constraints_en ? arr(p.constraints_en) : 'null'}, ${p.points ?? 100}, ${q(p.source ?? 'ICPC Hub — تأليف أصلي')}, ${arr(p.tags ?? [p.topic])}, ${timeLimitMsFor(p)}, ${p.memory_limit_mb ?? 256}, true)
on conflict (slug) do nothing;`);
  for (const [i, t] of p.tests.entries()) {
    lines.push(`insert into problem_tests (problem_id, ordinal, input, expected_output, is_sample, explanation_ar, explanation_en)
select id, ${i + 1}, ${q(t.input)}, ${q(t.output)}, ${t.is_sample}, ${q(t.explanation_ar ?? null)}, ${q(t.explanation_en ?? null)} from problems where slug = ${q(p.slug)};`);
  }
  for (const [i, h] of p.hints.entries()) {
    lines.push(`insert into problem_hints (problem_id, level, title, text, penalty_pct)
select id, ${i + 1}, ${q(h.title)}, ${q(h.text)}, ${HINT_PENALTIES[i]} from problems where slug = ${q(p.slug)};`);
  }
  // حلول التحقق هنا بـ JS، والمنصة بتقبل cpp/python/java بس — الاختبارات
  // هي اللي بتتحفظ وهي اللي بتحمي المسألة.
  if (p.solution_py) {
    lines.push(`insert into problem_solutions (problem_id, language, code, is_published)
select id, 'python', ${q(p.solution_py)}, false from problems where slug = ${q(p.slug)};`);
  }
}
lines.push('commit;');

const sqlFile = join(dir, 'insert.sql');
writeFileSync(sqlFile, lines.join('\n'));
const conn = process.env.BANK_PG_CONN;
if (!conn) {
  console.error('BANK_PG_CONN مش متظبط');
  process.exit(2);
}
execFileSync('psql', [conn, '-v', 'ON_ERROR_STOP=1', '-q', '-f', sqlFile], { stdio: 'inherit' });
console.log(`تم إدخال ونشر ${accepted.length} مسألة.`);
