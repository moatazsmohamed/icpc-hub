import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verdictKey, UNKNOWN_VERDICT } from './adapters.js';
import { EN_DICT } from '../i18n/dict/index.js';

/**
 * أسماء نتائج التصحيح: الطالب لازم يشوف اسم صادق لحالة تسليمه.
 * فشل محرك التصحيح مش "جواب غلط"، وأي حالة مش معروفة تبقى Unknown.
 */

const SERVER_VERDICTS = ['accepted', 'wrong_answer', 'time_limit', 'memory_limit', 'runtime_error', 'compilation_error', 'pending', 'internal_error'];

test('فشل التصحيح بيتقال عليه Judging unavailable مش جواب غلط', () => {
  assert.equal(verdictKey('internal_error'), 'Judging unavailable');
  assert.notEqual(verdictKey('internal_error'), 'Wrong Answer');
});

test('حالة مش معروفة بتطلع Unknown مش Wrong Answer', () => {
  assert.equal(verdictKey('something_new'), UNKNOWN_VERDICT);
  assert.equal(verdictKey(undefined), UNKNOWN_VERDICT);
});

test('كل نتائج السيرفر ليها اسم معروف', () => {
  for (const verdict of SERVER_VERDICTS) {
    assert.notEqual(verdictKey(verdict), UNKNOWN_VERDICT, verdict);
  }
});

test('كل اسم نتيجة ليه ترجمة في القاموس الإنجليزي', () => {
  const missing = SERVER_VERDICTS.map(verdictKey).filter((label) => !EN_DICT[label]);
  assert.deepEqual(missing, [], 'أسماء بدون ترجمة: ' + missing.join(', '));
});

test('السيرفر بيرجّع نفس أسماء النتائج اللي الواجهة بتعرفها', () => {
  const verdictSource = readFileSync(new URL('../../server/src/judge/verdict.js', import.meta.url), 'utf8');
  for (const verdict of SERVER_VERDICTS.filter((v) => v !== 'pending')) {
    assert.ok(verdictSource.includes(verdict), 'السيرفر مش بيرجّع ' + verdict);
  }
  const routeSource = readFileSync(new URL('../../server/src/routes/submissions.js', import.meta.url), 'utf8');
  assert.ok(routeSource.includes("'pending'"), 'حالة pending مش موجودة في مسار التسليم');
});
