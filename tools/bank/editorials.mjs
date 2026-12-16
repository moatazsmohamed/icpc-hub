#!/usr/bin/env node
/**
 * فاحص الشروحات (الـeditorials).
 *
 * الشروحات بتتكتب كملفات JSON في tools/bank/editorials/ — ملف لكل موضوع.
 * السكريبت ده بيتأكد إن كل شرح مربوط بمسألة موجودة فعلًا في البنك، وإن
 * الحقول الإلزامية مليانة، وإن الموضوع والصعوبة مطابقين للمسألة نفسها.
 * مفيش أي كتابة في الداتابيز هنا: ده فحص محتوى بس.
 *
 * الاستخدام:
 *   node editorials.mjs            # فحص + تقرير
 *   node editorials.mjs --json     # نفس الحاجة بمخرجات JSON
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const EDITORIALS_DIR = join(here, 'editorials');
const BATCHES_DIR = join(here, 'batches');

const REQUIRED = ['slug', 'title', 'topic', 'difficulty', 'idea', 'solution', 'complexity', 'pitfalls'];

// مسائل موجودة في الداتابيز بس (مش جاية من ملف دفعة) — زي مسائل الجولة التجريبية.
// الشرح ليها مقبول، لكن لازم يفضل مكتوب هنا عشان يبان إنها استثناء معروف.
const DB_ONLY = new Set([
  'electricity-bill',
  'training-sessions',
  'study-plan',
  'attendance-record',
  'palindrome-permutation',
  'cable-network',
  'primes-in-range',
  'pattern-occurrences',
  'coprime-count',
  'course-order',
  'gear-knapsack',
  'longest-wave',
  'merge-piles',
  'range-add-max',
  'score-board-queries',
  'shortest-road',
  'split-tasks',
  'student-groups',
  'team-assignment',
  'vault-xor',
]);

function loadProblems() {
  const bySlug = new Map();
  for (const file of readdirSync(BATCHES_DIR).filter((f) => f.endsWith('.json'))) {
    const rows = JSON.parse(readFileSync(join(BATCHES_DIR, file), 'utf8'));
    for (const problem of rows) bySlug.set(problem.slug, { ...problem, _file: file });
  }
  return bySlug;
}

function loadEditorials() {
  const out = [];
  for (const file of readdirSync(EDITORIALS_DIR).filter((f) => f.endsWith('.json'))) {
    const rows = JSON.parse(readFileSync(join(EDITORIALS_DIR, file), 'utf8'));
    for (const entry of rows) out.push({ ...entry, _file: file });
  }
  return out;
}

export function checkEditorials({ problems, editorials }) {
  const issues = [];
  const seen = new Map();
  for (const e of editorials) {
    const where = `${e._file}:${e.slug ?? '(بدون slug)'}`;
    for (const key of REQUIRED) {
      if (e[key] === undefined || e[key] === null || e[key] === '') issues.push(`${where}: حقل ناقص ${key}`);
    }
    if (Array.isArray(e.pitfalls) && e.pitfalls.length === 0) issues.push(`${where}: pitfalls فاضية`);
    if (e.complexity && (!e.complexity.time || !e.complexity.memory)) issues.push(`${where}: complexity ناقصة time أو memory`);
    if (seen.has(e.slug)) issues.push(`${where}: الشرح مكرر (موجود كمان في ${seen.get(e.slug)})`);
    else seen.set(e.slug, e._file);
    const problem = problems.get(e.slug);
    if (!problem && DB_ONLY.has(e.slug)) continue;
    if (!problem) { issues.push(`${where}: المسألة مش موجودة في البنك`); continue; }
    if (problem.topic !== e.topic) issues.push(`${where}: الموضوع ${e.topic} مش مطابق للمسألة (${problem.topic})`);
    if (problem.difficulty !== e.difficulty) issues.push(`${where}: الصعوبة ${e.difficulty} مش مطابقة (${problem.difficulty})`);
  }
  return { count: editorials.length, covered: seen.size, totalProblems: problems.size, issues };
}

const isMain = process.argv[1] && process.argv[1].endsWith('editorials.mjs');
if (isMain) {
  const problems = loadProblems();
  const editorials = loadEditorials();
  const result = checkEditorials({ problems, editorials });
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`شروحات: ${result.count} · مسائل مغطّاة: ${result.covered} من ${result.totalProblems}`);
    if (result.issues.length) {
      console.log(`مشاكل: ${result.issues.length}`);
      for (const issue of result.issues) console.log('  -', issue);
    } else {
      console.log('مفيش مشاكل: كل شرح مربوط بمسألة موجودة وحقوله كاملة.');
    }
  }
  process.exit(result.issues.length ? 1 : 0);
}
