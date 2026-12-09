/**
 * بنك المسائل بلغتين — حراسة الترجمة.
 *
 * الترجمة بتتحرك دفعة ورا دفعة، فالحاجتين اللي لازم يفضلوا صح:
 *   1) مفيش مسألة مترجمة *نص-نص*: يا كل حقول الإنجليزي موجودة يا مفيش ولا واحد.
 *   2) التغطية مابتقلّش: الرقم المسجّل في bilingual-coverage.json سلّم بيطلع
 *      بس، وأي دفعة جديدة لازم تحدّثه — فالترجمة ماترجعش لورا بالسهو.
 *
 * مصدر الحقيقة هو ملفات الدفعات (tools/bank/batches/*.json) اللي خط الإنتاج
 * بيقرا منها، مش الداتابيز — عشان الاختبار يشتغل من غير اتصال بأي مشروع.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  bilingualCoverage,
  bilingualIssues,
  hasAnyEnglish,
  isBilingual,
} from '../../tools/bank/bilingual.mjs';

// fileURLToPath مش pathname: pathname متشفّر على ويندوز وبيبوّظ المسار.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const BATCH_DIR = path.join(ROOT, 'tools/bank/batches');
const FLOOR_FILE = path.join(ROOT, 'tools/bank/bilingual-coverage.json');
const ARABIC = /[\u0600-\u06FF]/;

/** تشغيل الحل المرجعي للمسألة على مدخل، زي ما خط الإنتاج بيعمل. */
function runSolution(source, input) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bank-'));
  const file = path.join(dir, 'solution.cjs');
  fs.writeFileSync(file, source);
  try {
    return execFileSync(process.execPath, [file], { input, encoding: 'utf8', timeout: 5000 }).trim();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function loadBatches() {
  return fs
    .readdirSync(BATCH_DIR)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => ({
      file: name,
      problems: JSON.parse(fs.readFileSync(path.join(BATCH_DIR, name), 'utf8')),
    }));
}

const batches = loadBatches();

/**
 * مسألة واحدة لكل slug. فيه ملفات دفعات بصيغة `batch-Nb.json` بتعيد مسائل
 * ظهرت قبل كده، وخط الإنتاج بيدخل بـ `on conflict (slug) do nothing` —
 * يعني اللي بيفوز هو أول ظهور، وده اللي بنحسب عليه التغطية.
 */
function uniqueProblems() {
  const bySlug = new Map();
  for (const { file, problems } of batches) {
    for (const problem of problems) {
      if (!bySlug.has(problem.slug)) bySlug.set(problem.slug, { file, problem });
    }
  }
  return [...bySlug.values()];
}

const everyProblem = uniqueProblems();

test('البنك فيه مسائل، ومفيش slug متكرر جوه الدفعة الواحدة', () => {
  assert.ok(everyProblem.length > 0, 'مفيش دفعات في tools/bank/batches');
  for (const { file, problems } of batches) {
    const slugs = problems.map((p) => p.slug);
    assert.equal(new Set(slugs).size, slugs.length, `slug متكرر جوه ${file}`);
  }
});

test('كل مسألة إما بلغتين كاملة أو عربي بس — مفيش نص-نص', () => {
  const broken = everyProblem
    .filter(({ problem }) => hasAnyEnglish(problem))
    .map(({ file, problem }) => ({ file, slug: problem.slug, issues: bilingualIssues(problem) }))
    .filter((row) => row.issues.length);

  assert.deepEqual(
    broken.map((row) => `${row.file}:${row.slug} → ${row.issues.join('، ')}`),
    [],
    'مسائل ترجمتها ناقصة',
  );
});

test('الحقول الإنجليزية مفيهاش نص عربي متنسخ', () => {
  const leaked = everyProblem
    .filter(({ problem }) => hasAnyEnglish(problem))
    .flatMap(({ file, problem }) => {
      const rows = [];
      for (const field of ['statement_en', 'input_format_en', 'output_format_en']) {
        if (ARABIC.test(String(problem[field] ?? ''))) rows.push(`${file}:${problem.slug}.${field}`);
      }
      for (const [i, line] of (problem.constraints_en ?? []).entries()) {
        if (ARABIC.test(String(line))) rows.push(`${file}:${problem.slug}.constraints_en[${i}]`);
      }
      return rows;
    });

  assert.deepEqual(leaked, []);
});

test('شرح المثال: العربي والإنجليزي مع بعض أو مفيش خالص', () => {
  const half = everyProblem.flatMap(({ file, problem }) =>
    (problem.samples ?? [])
      .map((sample, index) => ({ sample, index }))
      .filter(({ sample }) => Boolean(sample.explanation_ar) !== Boolean(sample.explanation_en))
      .map(({ index }) => `${file}:${problem.slug} شرح المثال ${index + 1}`),
  );

  assert.deepEqual(half, []);
});

test('كل مسألة عندها عنوان إنجليزي', () => {
  const missing = everyProblem
    .filter(({ problem }) => !String(problem.title_en ?? '').trim())
    .map(({ file, problem }) => `${file}:${problem.slug}`);

  assert.deepEqual(missing, []);
});

test('تغطية الترجمة مابتقلّش — الرقم المسجّل لازم يساوي الحقيقي', () => {
  const floor = JSON.parse(fs.readFileSync(FLOOR_FILE, 'utf8'));
  const coverage = bilingualCoverage(everyProblem.map(({ problem }) => problem));

  assert.equal(coverage.partial, 0, 'فيه مسائل مترجمة نص-نص');
  assert.equal(coverage.total, floor.total, 'عدد مسائل البنك اتغير — حدّث tools/bank/bilingual-coverage.json');
  assert.ok(
    coverage.translated >= floor.translated,
    `التغطية نزلت: ${coverage.translated} < ${floor.translated}`,
  );
  assert.equal(
    coverage.translated,
    floor.translated,
    'فيه ترجمة جديدة — ارفع الرقم في tools/bank/bilingual-coverage.json (سلّم بيطلع بس)',
  );
  assert.equal(
    everyProblem.filter(({ problem }) => isBilingual(problem)).length,
    coverage.translated,
  );
});

test('كل مثال مترجم متحقق بحل المسألة نفسه', () => {
  // الشرح الإنجليزي لمثال لا معنى له لو المثال نفسه مش مطابق للحل. التشغيل
  // هنا بيمسك الحالتين: مخرج مثال غلط، وحل مرجعي بيتصرف غلط على طرف (زي m = 1).
  const translated = everyProblem.filter(({ problem }) => isBilingual(problem));
  assert.ok(translated.length > 0, 'مفيش مسائل مترجمة لسه');

  const failures = [];
  for (const { file, problem } of translated) {
    if (!problem.solution) {
      failures.push(`${file}:${problem.slug} مفيش حل مرجعي`);
      continue;
    }
    for (const [index, sample] of (problem.samples ?? []).entries()) {
      const got = runSolution(problem.solution, sample.input);
      const want = String(sample.output).trim();
      if (got !== want) {
        failures.push(`${file}:${problem.slug} المثال ${index + 1}: الحل بيطلع ${got} والمكتوب ${want}`);
      }
    }
  }

  assert.deepEqual(failures, []);
});

/**
 * مسائل بتاخد المودولاس كمدخل (زي a^b mod m): الحل المرجعي والحل الساذج
 * الاتنين لازم يطلعوا 0 لما m = 1، لأن أي عدد باقي قسمته على 1 هو 0.
 * أي مسألة جديدة فيها مودولاس كمدخل لازم تتسجل هنا، وإلا الاختبار بيفشل.
 */
const MODULUS_INPUT_CASES = {
  'power-mod': ['3 0 1\n', '2 5 1\n', '0 0 1\n'],
  'power-mod-fast': ['3 0 1\n', '2 5 1\n', '0 0 1\n'],
};

test('كل مسألة فيها مودولاس كمدخل: الحل والـ brute يطلعوا 0 على m = 1', () => {
  const bySlug = new Map(everyProblem.map(({ file, problem }) => [problem.slug, { file, problem }]));

  const withModulus = everyProblem
    .filter(({ problem }) => {
      const text = `${problem.output_format ?? ''} ${problem.output_format_en ?? ''}`;
      return /\bmod\s+[a-zA-Z]\b/.test(text) || /على\s*m\b/.test(text);
    })
    .map(({ file, problem }) => ({ file, slug: problem.slug }));

  assert.deepEqual(
    withModulus.filter(({ slug }) => !MODULUS_INPUT_CASES[slug]).map(({ file, slug }) => `${file}:${slug}`),
    [],
    'مسألة فيها مودولاس كمدخل ومفيش لها حالة m = 1 في MODULUS_INPUT_CASES',
  );

  const failures = [];
  for (const [slug, cases] of Object.entries(MODULUS_INPUT_CASES)) {
    const entry = bySlug.get(slug);
    if (!entry) {
      failures.push(`${slug}: مش موجود في الدفعات`);
      continue;
    }
    for (const input of cases) {
      for (const field of ['solution', 'brute']) {
        if (!entry.problem[field]) {
          failures.push(`${slug}: مفيش ${field}`);
          continue;
        }
        const got = runSolution(entry.problem[field], input);
        if (got !== '0') failures.push(`${slug} (${field}) على ${JSON.stringify(input)}: طلع ${got} بدل 0`);
      }
    }
  }

  assert.deepEqual(failures, []);
});

test('مفيش حل مرجعي بيعمل dequeue بـ shift() — ده بيحوّل الطابور لـ O(n²)', () => {
  // shift() على مصفوفة بينقل كل العناصر، فطابور بيكبر لـ n بيبقى تربيعي حتى لو
  // الخوارزمية نفسها خطية. الحل: مؤشر رأس أو deque حقيقي (pushFront/popFront).
  const offenders = everyProblem
    .filter(({ problem }) => /\.shift\(\)/.test(problem.solution ?? ''))
    .map(({ file, problem }) => `${file}:${problem.slug}`);

  assert.deepEqual(offenders, [], 'حل مرجعي بيستخدم shift() على طابور');
});

/**
 * مسائل أرقامها بتعدي 2^53: أي قراءة بتمر على Number بتقرّب الرقم، فلازم
 * المدخلات تتقري كنصوص وتتحول لـ BigInt على طول. الأجوبة هنا محسوبة بحساب
 * صحيح مستقل مش بالحل نفسه.
 */
const BIG_NUMBER_CASES = {
  'product-of-array-elements': [['2\n1000000000000000000 3\n', '147']],
  'longest-subarray-sum-at-most-k': [['3 1000000000000000000\n600000000000000000 400000000000000000 1\n', '2']],
  'subarray-product-less-than-k': [['2 1000000000000000001\n1000000000000000000 1\n', '3']],
  'sum-of-all-subarray-mins': [['2\n1000000000000000000 1\n', '51']],
  'product-except-self': [['2\n1000000000000000000 2\n', '2 49']],
  'sum-of-all-odd-length-subarrays': [['1\n1000000000000000000\n', '49']],
  'count-subsets-with-even-sum': [['2\n1000000000000000000 1000000000000000001\n', '2']],
  'sum-of-absolute-differences': [['2\n0 1000000000000000000\n', '1000000000000000000']],
  'check-straight-line': [['3\n0 0\n1 1\n1000000000000000000 1000000000000000000\n', 'YES']],
  'min-moves-to-equal-array-elements': [['2\n0 1000000000000000000\n', '1000000000000000000']],
  'count-ways-to-split-into-three': [['3\n1000000000000000000 1000000000000000000 1000000000000000000\n', '1']],
};

test('مسائل الأرقام الكبيرة: الحل بيطلع الجواب الصح على قيم فوق 2^53', () => {
  const bySlug = new Map(everyProblem.map(({ problem }) => [problem.slug, problem]));
  const failures = [];
  for (const [slug, cases] of Object.entries(BIG_NUMBER_CASES)) {
    const problem = bySlug.get(slug);
    if (!problem) {
      failures.push(`${slug}: مش موجود في الدفعات`);
      continue;
    }
    for (const [input, want] of cases) {
      const got = runSolution(problem.solution, input);
      if (got !== want) failures.push(`${slug} على ${JSON.stringify(input)}: طلع ${got} بدل ${want}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('مفيش حل مرجعي بيقرأ الأرقام بـ Number وبعدين يحوّلها BigInt', () => {
  const offenders = everyProblem
    .filter(({ problem }) => {
      const source = problem.solution ?? '';
      return source.includes('.map(Number)') && source.includes('BigInt(');
    })
    .map(({ file, problem }) => `${file}:${problem.slug}`);

  assert.deepEqual(offenders, [], 'حل مرجعي بيقرأ بـ Number قبل BigInt — أي قيمة فوق 2^53 هتتقرّب');
});

const FIXED_CASES = {
  'coin-change-ways': [
    ['2 2\n2 2\n', '1'],
    ['3 3\n1 1 2\n', '2'],
  ],
  'boats-to-save-people': [
    ['2 5\n5 5\n', '2'],
    ['2 5\n4 4\n', '2'],
  ],
};

test('حالات حدّية: فئات متكررة وأوزان على حد القارب', () => {
  const bySlug = new Map(everyProblem.map(({ problem }) => [problem.slug, problem]));
  const failures = [];
  for (const [slug, cases] of Object.entries(FIXED_CASES)) {
    const problem = bySlug.get(slug);
    if (!problem) {
      failures.push(`${slug}: مش موجود في الدفعات`);
      continue;
    }
    for (const [input, want] of cases) {
      for (const field of ['solution', 'brute']) {
        const got = runSolution(problem[field], input);
        if (got !== want) failures.push(`${slug} (${field}) على ${JSON.stringify(input)}: ${got} بدل ${want}`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('مفيش حالة اختبار بتخالف قيود المسألة — وزن القارب مش أكبر من الحد', () => {
  const bad = [];
  for (const { file, problem } of everyProblem) {
    if (problem.slug !== 'boats-to-save-people') continue;
    for (const [index, test] of (problem.tests ?? []).entries()) {
      const nums = String(test.input).trim().split(/\s+/).map(Number);
      const n = nums[0];
      const limit = nums[1];
      for (let i = 0; i < n; i += 1) {
        const w = nums[2 + i];
        if (w > limit) bad.push(`${file}:${problem.slug} حالة ${index + 1}: وزن ${w} أكبر من الحد ${limit}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

/**
 * أمانة الترجمة — الجزء اللي ينفع يتقاس ميكانيكيًا من tools/bank/fidelity-checklist.md:
 * نفس عدد القيود، ونفس الأرقام والحدود فيها، وصيغة مدخل ومخرج موجودة.
 */
function numbersIn(text) {
  // الأرقام بإشارتها: سالب وموجب مختلفين، والأس بيتقارن كجزء من الرقم (10^9).
  const normalized = String(text).replace(/[\u2212\u2013]/g, '-');
  return (normalized.match(/-?\d+(?:\^\d+)?/g) ?? []).sort().join(',');
}

test('أمانة الترجمة: القيود الإنجليزية بنفس عدد وأرقام القيود العربية', () => {
  // الحارس نفسه: تغيير إشارة حد لازم يتلقط.
  assert.notEqual(numbersIn('-10^9 ≤ ai'), numbersIn('10^9 ≤ ai'), 'الحارس بيسقط إشارة السالب');
  assert.notEqual(numbersIn('-10^9 ≤ ai'), numbersIn('-10^8 ≤ ai'), 'الحارس بيسقط قيمة الأس');
  const failures = [];
  for (const { file, problem } of everyProblem) {
    if (!isBilingual(problem)) continue;
    const ar = problem.constraints ?? [];
    const en = problem.constraints_en ?? [];
    if (ar.length !== en.length) {
      failures.push(`${file}:${problem.slug}: ${ar.length} قيد عربي مقابل ${en.length} إنجليزي`);
      continue;
    }
    for (let i = 0; i < ar.length; i += 1) {
      if (numbersIn(ar[i]) !== numbersIn(en[i])) {
        failures.push(`${file}:${problem.slug} القيد ${i + 1}: أرقام مختلفة بين العربي والإنجليزي`);
      }
    }
    for (const field of ['input_format_en', 'output_format_en', 'statement_en']) {
      if (!String(problem[field] ?? '').trim()) failures.push(`${file}:${problem.slug}: ${field} فاضي`);
    }
  }
  assert.deepEqual(failures, []);
});
