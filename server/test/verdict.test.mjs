import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOutput,
  outputsMatch,
  firstDifference,
  aggregateVerdict,
  publicTestSummary,
} from '../src/judge/verdict.js';

test('تطبيع المخرجات: مسافات وأسطر جديدة زيادة', () => {
  assert.equal(normalizeOutput('5   \n\n'), '5');
  assert.equal(normalizeOutput('a\r\nb\r\n'), 'a\nb');
  assert.equal(normalizeOutput('  1 2 3  '), '1 2 3');
});

test('المقارنة بتتجاهل المسافات الزايدة لكن مش القيم', () => {
  assert.equal(outputsMatch('5\n', '5'), true);
  assert.equal(outputsMatch('1 2 3\n', '1  2   3\n\n'), true);
  assert.equal(outputsMatch('1 2 3', '1 2 4'), false);
  assert.equal(outputsMatch('1 2', '1 2 3'), false);
  assert.equal(outputsMatch('', ''), true);
});

test('أول اختلاف بيرجّع مكانه', () => {
  const diff = firstDifference('1 2 9', '1 2 3');
  assert.deepEqual(diff, { index: 2, actual: '9', expected: '3' });
  assert.equal(firstDifference('1 2', '1 2'), null);
});

test('كل التستات ناجحة = accepted ونقاط المسألة', () => {
  const result = aggregateVerdict(
    { status: 'ok', tests: [{ status: 'pass', time_ms: 12 }, { status: 'pass', time_ms: 31 }] },
    300,
  );
  assert.equal(result.verdict, 'accepted');
  assert.equal(result.points, 300);
  assert.equal(result.tests_passed, 2);
  assert.equal(result.tests_total, 2);
  assert.equal(result.runtime_ms, 31);
});

test('أول فشل هو اللي بيحدد النتيجة', () => {
  const wrong = aggregateVerdict(
    { status: 'ok', tests: [{ status: 'pass' }, { status: 'wrong_answer' }] },
    300,
  );
  assert.equal(wrong.verdict, 'wrong_answer');
  assert.equal(wrong.points, 0);
  assert.equal(wrong.tests_passed, 1);

  const tle = aggregateVerdict({ status: 'ok', tests: [{ status: 'time_limit' }] }, 300);
  assert.equal(tle.verdict, 'time_limit');

  const mle = aggregateVerdict({ status: 'ok', tests: [{ status: 'memory_limit' }] }, 300);
  assert.equal(mle.verdict, 'memory_limit');
});

test('خطأ الترجمة بيتقصّ قصير ومفيش نقاط', () => {
  const result = aggregateVerdict(
    { status: 'compilation_error', compile_output: 'x'.repeat(9000), tests: [] },
    600,
  );
  assert.equal(result.verdict, 'compilation_error');
  assert.equal(result.points, 0);
  assert.equal(result.compile_output.length, 4000);
});

test('فشل المحرك = internal_error مش wrong_answer', () => {
  const result = aggregateVerdict({ status: 'internal_error', tests: [] }, 300);
  assert.equal(result.verdict, 'internal_error');
});

test('الملخص العام ما بيسرّبش تفاصيل التستات المخفية', () => {
  const summary = publicTestSummary([
    { index: 0, status: 'pass', is_sample: true, time_ms: 5, actual_preview: '9', expected_preview: '9' },
    { index: 1, status: 'wrong_answer', is_sample: false, time_ms: 7, actual_preview: 'سري', expected_preview: 'سري' },
  ]);
  assert.equal(summary[0].actual_preview, '9');
  assert.equal(summary[1].actual_preview, undefined);
  assert.equal(summary[1].expected_preview, undefined);
});
