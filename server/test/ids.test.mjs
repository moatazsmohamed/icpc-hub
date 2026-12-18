/**
 * فاليديشن المعرّفات من المسار.
 *
 * العيب اللي اتصلح: `GET /api/duels/demo-duel` كان بيوصل للداتابيز، Postgres
 * بيرفض النص في عمود uuid (22P02)، والرد يبقى 500 «حصل خطأ في السيرفر».
 * الصح 400 برسالة تقول إن المعرّف نفسه غلط.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { UUID_RE, checkId, isUuid } from '../src/lib/ids.js';

const GOOD = '00000000-0000-4000-8000-000000000000';

test('UUID صالح بيعدي زي ما هو', () => {
  assert.equal(isUuid(GOOD), true);
  assert.equal(checkId(GOOD), GOOD);
  assert.equal(checkId(GOOD.toUpperCase()), GOOD.toUpperCase());
});

test('أي نص مش UUID بيترفض بـ400 قبل الداتابيز', () => {
  for (const bad of ['demo-duel', '', '123', null, undefined, GOOD + 'x', 'not-a-uuid']) {
    assert.equal(isUuid(bad), false, `كان المفروض يترفض: ${bad}`);
    assert.throws(() => checkId(bad), (err) => err.status === 400 && /مش صالح/.test(err.message));
  }
});

test('الرسالة بتقول أنهي معرّف', () => {
  assert.throws(() => checkId('x', 'معرّف التحدي'), /معرّف التحدي مش صالح/);
});

test('الـregex نفسه مش بيسيب أي شكل تاني يعدي', () => {
  assert.equal(UUID_RE.test('00000000000000000000000000000000'), false, 'من غير شرطات');
  assert.equal(UUID_RE.test('00000000-0000-4000-8000-00000000000'), false, 'ناقص خانة');
});
