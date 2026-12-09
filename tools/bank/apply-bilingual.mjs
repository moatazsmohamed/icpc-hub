#!/usr/bin/env node
/**
 * تحميل الترجمة الإنجليزية لمسائل موجودة بالفعل في البنك.
 *
 *   BANK_PG_CONN=postgresql://… node apply-bilingual.mjs --batch batches/batch-01.json
 *   node apply-bilingual.mjs --batch batches/batch-01.json --dry-run
 *
 * بيفرّق عن pipeline.mjs إنه *مش* بيضيف مسائل: بيحدّث الأعمدة الإنجليزية
 * بس، بمفتاح الـ slug. النص العربي والتستات والتلميحات مابتتلمسش.
 *
 * أي مسألة ترجمتها ناقصة بترفض قبل أي كتابة — مفيش تحديث نصف-نص.
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bilingualIssues, hasAnyEnglish, bilingualCoverage } from './bilingual.mjs';

const args = process.argv.slice(2);
const batchPath = args[args.indexOf('--batch') + 1];
const dryRun = args.includes('--dry-run');

if (!batchPath) {
  console.error('usage: node apply-bilingual.mjs --batch <file.json> [--dry-run]');
  process.exit(2);
}

const problems = JSON.parse(readFileSync(batchPath, 'utf8'));
const translated = problems.filter(hasAnyEnglish);

const broken = translated
  .map((p) => ({ slug: p.slug, issues: bilingualIssues(p) }))
  .filter((row) => row.issues.length);

if (broken.length) {
  console.error('الترجمة ناقصة في المسائل دي، مفيش أي كتابة:');
  for (const row of broken) console.error(` - ${row.slug}: ${row.issues.join('، ')}`);
  process.exit(1);
}

const coverage = bilingualCoverage(problems);
console.log(
  `${batchPath}: ${coverage.translated}/${coverage.total} مترجمة (${coverage.percent}%) — هيتحدّث ${translated.length} مسألة.`,
);

if (!translated.length) {
  console.log('مفيش ترجمة في الملف ده.');
  process.exit(0);
}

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
for (const p of translated) {
  lines.push(`update problems set
  statement_en = ${q(p.statement_en)},
  input_format_en = ${q(p.input_format_en)},
  output_format_en = ${q(p.output_format_en)},
  constraints_en = ${arr(p.constraints_en)}
where slug = ${q(p.slug)};`);
  // الشرح بيتعلّق بالمثال عن طريق نص المدخل — الأنسب من الـ ordinal اللي
  // بيتغير لو التستات اترتبت من جديد.
  for (const sample of p.samples ?? []) {
    if (!sample.explanation_ar && !sample.explanation_en) continue;
    lines.push(`update problem_tests set explanation_ar = ${q(sample.explanation_ar ?? null)}, explanation_en = ${q(sample.explanation_en ?? null)}
where problem_id = (select id from problems where slug = ${q(p.slug)}) and is_sample and input = ${q(sample.input)};`);
  }
}
lines.push('commit;');

if (dryRun) {
  console.log(lines.join('\n').slice(0, 1200));
  console.log('dry run: مفيش كتابة.');
  process.exit(0);
}

const conn = process.env.BANK_PG_CONN;
if (!conn) {
  console.error('BANK_PG_CONN مش متظبط');
  process.exit(2);
}

const dir = mkdtempSync(join(tmpdir(), 'bilingual-'));
const sqlFile = join(dir, 'update.sql');
writeFileSync(sqlFile, lines.join('\n'));
execFileSync('psql', [conn, '-v', 'ON_ERROR_STOP=1', '-q', '-f', sqlFile], { stdio: 'inherit' });
console.log(`تم تحديث ${translated.length} مسألة بالإنجليزي.`);
