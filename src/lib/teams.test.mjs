/**
 * قواعد الانضمام وإنشاء الفريق — نفس حدود السيرفر، بس على العميل.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createTeamBody, inviteCodeError, normaliseInviteCode, teamNameError } from './teams.js';

test('كود الدعوة بيتنظف: مسافات وحالة أحرف', () => {
  assert.equal(normaliseInviteCode('  AB12CD34EF  '), 'ab12cd34ef');
  assert.equal(normaliseInviteCode(null), '');
  assert.equal(normaliseInviteCode(undefined), '');
});

test('كود قصير أوي بيترفض قبل النداء', () => {
  assert.equal(inviteCodeError(''), 'invite_code_too_short');
  assert.equal(inviteCodeError('abc'), 'invite_code_too_short');
  assert.equal(inviteCodeError('  abcd  '), null);
  assert.equal(inviteCodeError('a'.repeat(65)), 'invite_code_too_long');
});

test('اسم الفريق: حرفين على الأقل و80 كحد أقصى', () => {
  assert.equal(teamNameError(''), 'team_name_too_short');
  assert.equal(teamNameError(' ا '), 'team_name_too_short');
  assert.equal(teamNameError('فريق القاهرة'), null);
  assert.equal(teamNameError('x'.repeat(81)), 'team_name_too_long');
});

test('جسم إنشاء الفريق: الاسم مقصوص والجامعة اختيارية', () => {
  assert.deepEqual(createTeamBody({ name: '  فريق A  ', university: '  القاهرة  ' }), {
    name: 'فريق A',
    university: 'القاهرة',
  });
  assert.deepEqual(createTeamBody({ name: 'فريق A', university: '   ' }), { name: 'فريق A' });
  assert.deepEqual(createTeamBody({}), { name: '' });
});
