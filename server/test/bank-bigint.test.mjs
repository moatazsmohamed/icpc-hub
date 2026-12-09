/**
 * حراسة حدود Number مقابل BigInt في بنك المسائل.
 *
 * الحل المرجعي والـ brute بيتشغلوا بـ JS، و Number بيبقى مضبوط للأعداد الصحيحة
 * لحد 2^53 − 1 بس. مسألة زي "طرق طلوع السلم" بـ n ≤ 90 جوابها
 * 4660046610375530309، و Number بيرجّع 4660046610375530000 — غلط من غير أي خطأ
 * ظاهر. القواعد نفسها اللي خط الإنتاج بيستخدمها في tools/bank/bigint.mjs.
 *
 * الاختبار بيمسك:
 *   1) مسألة بحد كبير من غير قرار مسجّل في tools/bank/bigint-boundary.json.
 *   2) قرار bigint-answer وحل أو brute بيستخدم Number.
 *   3) قرار bigint-input وحل أو brute بيقرا المدخل كله بـ Number.
 *   4) حالات الحد نفسها: الحل (والـ brute لو الحالة بتسمح) لازم يطلعوا القيمة
 *      المضبوطة المكتوبة في الملف.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { bigintIssues, statesBigBound } from '../../tools/bank/bigint.mjs';

// fileURLToPath مش pathname: pathname متشفّر على ويندوز وبيبوّظ المسار.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const BATCH_DIR = path.join(ROOT, 'tools/bank/batches');
const BOUNDARY_FILE = path.join(ROOT, 'tools/bank/bigint-boundary.json');

const boundary = JSON.parse(fs.readFileSync(BOUNDARY_FILE, 'utf8'));

function run(source, input) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bank-bigint-'));
  const file = path.join(dir, 'run.cjs');
  fs.writeFileSync(file, source);
  try {
    return execFileSync(process.execPath, [file], { input, encoding: 'utf8', timeout: 10000 }).trim();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** أول ظهور للـ slug، زي خط الإنتاج بالظبط (on conflict do nothing). */
function firstOccurrences() {
  const bySlug = new Map();
  const files = fs.readdirSync(BATCH_DIR).filter((n) => n.endsWith('.json')).sort();
  for (const name of files) {
    for (const problem of JSON.parse(fs.readFileSync(path.join(BATCH_DIR, name), 'utf8'))) {
      if (!bySlug.has(problem.slug)) bySlug.set(problem.slug, { file: name, problem });
    }
  }
  return bySlug;
}

const bySlug = firstOccurrences();

test('كل مسألة بحد ≥ 2^53 لها قرار مسجّل في ملف الحدود', () => {
  const unregistered = [...bySlug.values()]
    .filter(({ problem }) => statesBigBound(problem))
    .filter(({ problem }) => !boundary.audited[problem.slug])
    .map(({ file, problem }) => `${file}:${problem.slug}`);

  assert.deepEqual(unregistered, [], 'مسألة بحد كبير ومفيش لها قرار في tools/bank/bigint-boundary.json');
});

test('كل slug مسجّل موجود فعلًا في الدفعات', () => {
  const missing = Object.keys(boundary.audited).filter((slug) => !bySlug.has(slug));
  assert.deepEqual(missing, [], 'في tools/bank/bigint-boundary.json أسماء مش موجودة في الدفعات');
});

test('قواعد الحدود ماشية على كل مسألة مسجّلة', () => {
  const failures = [];
  for (const [slug, entry] of Object.entries(boundary.audited)) {
    const found = bySlug.get(slug);
    if (!found) continue;
    for (const issue of bigintIssues(found.problem, boundary)) {
      failures.push(`${slug} (${entry.status}): ${issue}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('كل slug مسجّل ليه حالة حدّية إلا لو حالته safe', () => {
  const missing = Object.entries(boundary.audited)
    .filter(([slug, entry]) => entry.status !== 'safe')
    .filter(([slug]) => !boundary.cases.some((row) => row.slug === slug))
    .map(([slug]) => slug);

  assert.deepEqual(missing, [], 'مسألة مسجّلة بحد كبير ومفيش لها حالة في cases');
});

test('حالات الحد: الحل (والـ brute) يطلعوا القيمة المضبوطة', () => {
  assert.ok(boundary.cases.length >= 30, 'حالات الحد قليلة');
  const failures = [];
  for (const row of boundary.cases) {
    const found = bySlug.get(row.slug);
    if (!found) {
      failures.push(`${row.slug}: مش موجود في الدفعات`);
      continue;
    }
    const fields = row.brute === false ? ['solution'] : ['solution', 'brute'];
    for (const field of fields) {
      const got = run(String(found.problem[field] ?? ''), row.input);
      if (got !== row.expected) {
        failures.push(`${row.slug} (${field}) على ${JSON.stringify(row.input.trim())}: طلع ${got} والمتوقع ${row.expected}`);
      }
    }
  }
  assert.deepEqual(failures, []);
});
