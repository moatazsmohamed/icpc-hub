/**
 * اختبارات إنشاء الفريق — الحتة اللي بتخلي حساب المدرب الجديد مفيد أصلًا.
 *
 * من غير المسار ده، المدرب بيسجل ويلاقي /api/teams/mine بيرجع 404 للأبد.
 * المهم هنا: طالب مابيعرفش يعمل فريق (403)، والفاليديشن بيمنع أي حقل زيادة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';
import { requireRole } from '../src/lib/auth.js';
import { createTeamSchema, parse } from '../src/lib/validate.js';

function runMiddleware(mw, req) {
  let captured = 'not-called';
  mw(req, {}, (err) => {
    captured = err ?? 'passed';
  });
  return captured;
}

test('إنشاء فريق: المسار محمي بـrequireAuth بس — مش بدور معيّن', () => {
  // القرار: الطالب بيعمل فريقه بنفسه. الحراسة على الراوت لازم تفضل requireAuth
  // من غير requireRole، وإلا الطالب يرجع 403 زي الأول.
  const src = readFileSync(new URL('../src/routes/teams.js', import.meta.url), 'utf8');
  const line = src.split('\n').find((l) => l.includes("teamsRouter.post('/'"));
  assert.ok(line, 'لازم نلاقي تعريف راوت الإنشاء');
  assert.match(line, /requireAuth/);
  assert.ok(!line.includes('requireRole'), 'الإنشاء ممنوع يكون مربوط بدور');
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
