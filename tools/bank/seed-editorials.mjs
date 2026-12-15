#!/usr/bin/env node
/**
 * زارع الشروحات: بيبني SQL من ملفات tools/bank/editorials/*.json
 * وبيحوّلها لصفوف في public.editorials مربوطة بالمسائل بالـslug.
 *
 * ليه SQL بدل ما نكتب في الداتابيز من السكريبت؟
 *   • مفيش أي سر في الريبو: السكريبت مش محتاج service role key ولا اتصال مباشر.
 *   • المخرجات قابلة للمراجعة في الـPR قبل التنفيذ، وidempotent (on conflict
 *     do update) فإعادة التشغيل بتحدّث نفس الصفوف.
 *
 * الاستخدام:
 *   node tools/bank/seed-editorials.mjs                 # SQL على الشاشة
 *   node tools/bank/seed-editorials.mjs --out /tmp/e.sql # SQL في ملف
 *   psql "$DATABASE_URL" -f /tmp/e.sql                   # التنفيذ
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const EDITORIALS_DIR = join(here, 'editorials');

const q = (value) => `'${String(value ?? '').replace(/'/g, "''")}'`;
const qOrNull = (value) => (value === undefined || value === null || value === '' ? 'null' : q(value));

function loadRows() {
  const rows = [];
  const seen = new Set();
  for (const file of readdirSync(EDITORIALS_DIR).filter((f) => f.endsWith('.json')).sort()) {
    const entries = JSON.parse(readFileSync(join(EDITORIALS_DIR, file), 'utf8'));
    for (const entry of entries) {
      if (!entry.slug) continue;
      if (seen.has(entry.slug)) throw new Error(`شرح مكرر: ${entry.slug}`);
      seen.add(entry.slug);
      rows.push({ ...entry, _file: file });
    }
  }
  return rows;
}

function buildSql(rows) {
  const values = rows.map(
    (r) =>
      `  (${q(r.slug)}, ${q(r.idea)}, ${q(r.solution)}, ${qOrNull(r.complexity?.time)}, ${qOrNull(
        r.complexity?.memory,
      )}, ${q(JSON.stringify(Array.isArray(r.pitfalls) ? r.pitfalls : []))}::jsonb, ${q(r._file)})`,
  );

  return `-- شروحات المسائل — مولّد من tools/bank/seed-editorials.mjs (${rows.length} شرح)
-- إعادة التشغيل آمنة: كل صف بيتحدّث بمفتاح problem_id.
with v (slug, idea, solution, time_complexity, memory_complexity, pitfalls, source_file) as (
  values
${values.join(',\n')}
)
insert into public.editorials as e
  (problem_id, idea, solution, time_complexity, memory_complexity, pitfalls, source_file, updated_at)
select p.id, v.idea, v.solution, v.time_complexity, v.memory_complexity, v.pitfalls, v.source_file, now()
from v
join public.problems p on p.slug = v.slug
on conflict (problem_id) do update set
  idea = excluded.idea,
  solution = excluded.solution,
  time_complexity = excluded.time_complexity,
  memory_complexity = excluded.memory_complexity,
  pitfalls = excluded.pitfalls,
  source_file = excluded.source_file,
  updated_at = now();
`;
}

const rows = loadRows();
const sql = buildSql(rows);
const outIndex = process.argv.indexOf('--out');
if (outIndex !== -1 && process.argv[outIndex + 1]) {
  writeFileSync(process.argv[outIndex + 1], sql);
  console.error(`كتبت ${rows.length} شرح في ${process.argv[outIndex + 1]}`);
} else {
  process.stdout.write(sql);
}
