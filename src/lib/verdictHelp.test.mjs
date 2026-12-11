import test from 'node:test';
import assert from 'node:assert/strict';
import { needsFix, verdictHelp } from './verdictHelp.js';

test('كل حكم معروف ليه شرح وخطوة تالية', () => {
  for (const status of [
    'accepted',
    'wrong_answer',
    'time_limit_exceeded',
    'memory_limit_exceeded',
    'runtime_error',
    'compilation_error',
    'internal_error',
  ]) {
    const help = verdictHelp(status);
    assert.ok(help.what.length > 10, `شرح ناقص لـ${status}`);
    assert.ok(help.next.length > 10, `خطوة تالية ناقصة لـ${status}`);
  }
});

test('حكم غير معروف بيرجع نص افتراضي بدل ما يوقع', () => {
  const help = verdictHelp('something_new');
  assert.ok(help.what && help.next);
  assert.equal(verdictHelp(undefined).what, help.what);
});

test('needsFix بيميّز الأحكام اللي محتاجة تعديل كود', () => {
  assert.equal(needsFix('accepted'), false);
  assert.equal(needsFix('pending'), false);
  assert.equal(needsFix('internal_error'), false);
  assert.equal(needsFix('wrong_answer'), true);
  assert.equal(needsFix('compilation_error'), true);
});
