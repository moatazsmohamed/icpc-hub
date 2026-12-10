/**
 * كود دعوة الفريق: للمدرب والأدمن بس.
 *
 * الكود هو مفتاح الانضمام، فطلوعه لعضو عادي (طالب) معناه إن أي حد شايف رد
 * اللوحة يقدر يضم ناس للفريق.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { teamSummary } from '../src/lib/teamView.js';

const TEAM = {
  id: 't1',
  name: 'فريق القاهرة',
  university: 'القاهرة',
  invite_code: 'ab12cd34ef',
  created_at: '2026-12-01T10:00:00Z',
};

test('المدرب بيشوف كود الدعوة', () => {
  const out = teamSummary({ team: TEAM, coachName: 'أ. محمد', viewerRole: 'coach' });
  assert.equal(out.invite_code, 'ab12cd34ef');
  assert.equal(out.coach_name, 'أ. محمد');
});

test('الأدمن بيشوف الكود كمان', () => {
  assert.equal(teamSummary({ team: TEAM, viewerRole: 'admin' }).invite_code, 'ab12cd34ef');
});

test('العضو العادي مابيشوفش الكود خالص', () => {
  const out = teamSummary({ team: TEAM, viewerRole: 'member' });
  assert.equal('invite_code' in out, false);
  assert.equal(out.name, 'فريق القاهرة');
});

test('بيتحمل فريق ناقص الحقول', () => {
  const out = teamSummary({ team: { id: 't2' }, viewerRole: 'coach' });
  assert.equal(out.invite_code, null);
  assert.equal(out.name, '');
});
