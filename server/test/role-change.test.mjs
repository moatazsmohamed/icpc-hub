/**
 * قواعد تغيير الأدوار (roleChangeDecision) — الدورة الحياتية:
 * التسجيل student، والترقية بأدمن بس، وممنوع تغيير دور النفس،
 * وممنوع تنزيل آخر أدمن.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { roleChangeDecision } from '../src/lib/roleChange.js';

const base = { actorId: 'admin-1', targetId: 'user-1', targetRole: 'student', nextRole: 'coach', adminCount: 2 };

test('أدمن يرقّي طالب لمدرب: مسموح', () => {
  assert.deepEqual(roleChangeDecision(base), { ok: true, changed: true });
});

test('أدمن يعيّن أدمن جديد: مسموح', () => {
  assert.deepEqual(roleChangeDecision({ ...base, nextRole: 'admin' }), { ok: true, changed: true });
});

test('تغيير دور النفس ممنوع (حتى لو أدمن)', () => {
  const d = roleChangeDecision({ ...base, targetId: 'admin-1', targetRole: 'admin', nextRole: 'student' });
  assert.equal(d.ok, false);
  assert.equal(d.status, 400);
});

test('تنزيل آخر أدمن ممنوع', () => {
  const d = roleChangeDecision({ ...base, targetRole: 'admin', nextRole: 'coach', adminCount: 1 });
  assert.equal(d.ok, false);
  assert.equal(d.status, 409);
});

test('تنزيل أدمن وفيه غيره مسموح', () => {
  assert.deepEqual(
    roleChangeDecision({ ...base, targetRole: 'admin', nextRole: 'student', adminCount: 3 }),
    { ok: true, changed: true },
  );
});

test('دور مش معروف مرفوض', () => {
  for (const nextRole of ['root', '', 'ADMIN', undefined, null, 1]) {
    const d = roleChangeDecision({ ...base, nextRole });
    assert.equal(d.ok, false, `nextRole=${JSON.stringify(nextRole)}`);
    assert.equal(d.status, 400);
  }
});

test('نفس الدور الحالي: نجاح من غير تغيير', () => {
  assert.deepEqual(roleChangeDecision({ ...base, nextRole: 'student' }), { ok: true, changed: false });
});
