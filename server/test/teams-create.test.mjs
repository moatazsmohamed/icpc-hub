/**
 * اختبارات إنشاء الفريق — الحتة اللي بتخلي حساب المدرب الجديد مفيد أصلًا.
 *
 * من غير المسار ده، المدرب بيسجل ويلاقي /api/teams/mine بيرجع 404 للأبد.
 * المهم هنا: طالب مابيعرفش يعمل فريق (403)، والفاليديشن بيمنع أي حقل زيادة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { requireRole } from '../src/lib/auth.js';
import { createTeamSchema, parse } from '../src/lib/validate.js';

function runMiddleware(mw, req) {
  let captured = 'not-called';
  mw(req, {}, (err) => {
    captured = err ?? 'passed';
  });
  return captured;
}

test('إنشاء فريق: المدرب والأدمن بيعدّوا، الطالب بيترفض 403', () => {
  const guard = requireRole('coach', 'admin');
  assert.equal(runMiddleware(guard, { user: { id: 'c1', role: 'coach' } }), 'passed');
  assert.equal(runMiddleware(guard, { user: { id: 'a1', role: 'admin' } }), 'passed');

  const err = runMiddleware(guard, { user: { id: 's1', role: 'student' } });
  assert.equal(err.status, 403);
  assert.equal(err.code, 'forbidden');
});

test('إنشاء فريق: من غير جلسة 401', () => {
  assert.equal(runMiddleware(requireRole('coach', 'admin'), {}).status, 401);
});

test('اسم الفريق: حرفين على الأقل و80 كحد أقصى', () => {
  assert.deepEqual(parse(createTeamSchema, { name: 'فريق النيل' }), { name: 'فريق النيل' });
  assert.deepEqual(parse(createTeamSchema, { name: 'Cairo Tigers', university: 'ASU' }), {
    name: 'Cairo Tigers',
    university: 'ASU',
  });
  assert.throws(() => parse(createTeamSchema, { name: 'x' }));
  assert.throws(() => parse(createTeamSchema, { name: 'ا'.repeat(81) }));
  assert.throws(() => parse(createTeamSchema, { name: '' }));
});

test('إنشاء فريق: أي حقل برّه السكيما بيترفض (coach_id مش من العميل)', () => {
  assert.throws(() => parse(createTeamSchema, { name: 'فريق', coach_id: 'x' }));
  assert.throws(() => parse(createTeamSchema, { name: 'فريق', invite_code: 'abc' }));
});
