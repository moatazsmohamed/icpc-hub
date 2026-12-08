#!/usr/bin/env node
/**
 * دمج ملفات بنك المسائل في ملف واحد بالشكل اللي سكريبت الاستيراد بياخده.
 *
 *   node scripts/merge-problem-bank.mjs --dir ../data/problems --out ../content/problems.json
 *   node scripts/merge-problem-bank.mjs --dir ../data/problems --dry-run
 *
 * ليه؟ بنك المسائل متقسم أربع ملفات (problems / problem_tests /
 * problem_hints / problem_solutions) عشان يبقى سهل مراجعته، والاستيراد
 * بياخد ملف واحد. السكريبت ده بيحوّل ويتحقق، ومش بيكتب أي حاجة في الداتابيز —
 * بعديه بتشغّل:
 *
 *   npm run import:problems -- --file ../content/problems.json
 *
 * التحويلات اللي بيعملها (كلها مكتوبة ومقصودة):
 *   • difficulty: سهل/متوسط/صعب → Easy/Medium/Hard
 *   • constraints: نص فيه نقاط "- " → مصفوفة سطور
 *   • hints: المستوى بيتحول لـ title + penalty_pct من جدولين ثابتين
 *   • solutions: cpp17 → cpp (أسماء اللغات اللي الـ judge بيفهمها)
 *   • code: A, B, C… حسب ترتيب المسائل (مطلوب لمسائل المسابقات)
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { timeLimitMsFor } from '../../tools/bank/timelimit.mjs';
import {
  problemBankFileSchema,
  HINT_TITLES,
  HINT_PENALTY,
  DIFFICULTY_MAP,
} from '../src/lib/problemBank.js';

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};

const dir = path.resolve(getArg('dir', '../data/problems'));
const out = path.resolve(getArg('out', '../content/problems.json'));
const dryRun = args.includes('--dry-run');

const readJson = (name) => JSON.parse(readFileSync(path.join(dir, name), 'utf8'));

const problems = readJson('problems.json');
const tests = readJson('problem_tests.json');
const hints = readJson('problem_hints.json');
const solutions = readJson('problem_solutions.json');

const byProblem = (rows) => {
  const map = new Map();
  for (const row of rows) {
    const list = map.get(row.problem_id) ?? [];
    list.push(row);
    map.set(row.problem_id, list);
  }
  return map;
};

const testsOf = byProblem(tests);
const hintsOf = byProblem(hints);
const solutionsOf = byProblem(solutions);

const constraintsToArray = (value) => {
  if (Array.isArray(value)) return value;
  return String(value ?? '')
    .split('\n')
    .map((line) => line.replace(/^\s*[-*]\s*/, '').trim())
    .filter(Boolean);
};

const titleFromSlug = (slug) =>
  slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const merged = problems.map((problem, index) => {
  const difficulty = DIFFICULTY_MAP[problem.difficulty];
  if (!difficulty) {
    throw new Error(`${problem.slug}: صعوبة غير معروفة "${problem.difficulty}"`);
  }

  const problemTests = (testsOf.get(problem.id) ?? []).map((test) => ({
    input: test.input ?? '',
    expected_output: test.expected_output,
    is_sample: Boolean(test.is_sample),
  }));

  const problemHints = (hintsOf.get(problem.id) ?? []).map((hint) => ({
    level: hint.level,
    title: hint.title || HINT_TITLES[hint.level] || `تلميح ${hint.level}`,
    text: hint.text,
    penalty_pct: hint.penalty_pct ?? HINT_PENALTY[hint.level] ?? 0,
  }));

  const problemSolutions = (solutionsOf.get(problem.id) ?? []).map((solution) => ({
    language: solution.language === 'cpp17' ? 'cpp' : solution.language,
    code: solution.code,
    is_published: Boolean(solution.is_published),
  }));

  return {
    slug: problem.slug,
    code: problem.code || LETTERS[index % LETTERS.length],
    title: problem.title,
    title_en: problem.title_en || titleFromSlug(problem.slug),
    topic: problem.topic,
    difficulty,
    statement_ar: problem.statement_ar,
    input_format: problem.input_format,
    output_format: problem.output_format,
    constraints: constraintsToArray(problem.constraints),
    points: problem.points ?? 100,
    source: problem.source,
    tags: problem.tags?.length ? problem.tags : [problem.topic],
    time_limit_ms: timeLimitMsFor(problem),
    memory_limit_mb: problem.memory_limit_mb ?? 256,
    is_published: problem.is_published ?? true,
    tests: problemTests,
    hints: problemHints,
    solutions: problemSolutions,
  };
});

const payload = { problems: merged };
const parsed = problemBankFileSchema.safeParse(payload);
if (!parsed.success) {
  console.error('الملف الناتج فيه مشاكل:');
  for (const issue of parsed.error.issues) {
    console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const sampleCount = merged.reduce((sum, p) => sum + p.tests.filter((t) => t.is_sample).length, 0);
const testCount = merged.reduce((sum, p) => sum + p.tests.length, 0);
const hintCount = merged.reduce((sum, p) => sum + p.hints.length, 0);

console.log(`اتدمج ${merged.length} مسألة · ${testCount} تست (${sampleCount} عينة) · ${hintCount} تلميح`);
for (const problem of merged) {
  console.log(
    `  ${problem.code} · ${problem.slug} · ${problem.difficulty} · ${problem.tests.length} تست · ${problem.hints.length} تلميح`,
  );
}

if (dryRun) {
  console.log('\n(dry run — مفيش ملف اتكتب)');
} else {
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`\nاتكتب: ${out}`);
  console.log('بعد كده: npm run import:problems -- --file ' + path.relative(process.cwd(), out));
}
