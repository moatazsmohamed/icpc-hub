import test from 'node:test';
import assert from 'node:assert/strict';
import { DELETE_CONFIRM_WORD, teamBlockMessage, validateDeleteRequest } from '../src/lib/accountDeletion.js';

/**
 * حذف الحساب — الحذف نهائي، فكل رفض لازم يحصل قبل أي لمسة للداتابيز:
 * كلمة تأكيد مكتوبة، كلمة مرور موجودة، ومفيش فريق باسم المستخدم كمدرب.
 */

test('كلمة التأكيد المطلوبة هي DELETE', () => {
  assert.equal(DELETE_CONFIRM_WORD, 'DELETE');
});

test('طلب ناقص التأكيد بيترفض', () => {
  const result = validateDeleteRequest({ password: 'x', confirm: '' });
  assert.equal(result.ok, false);
  assert.match(result.message, /DELETE/);
});

test('تأكيد بكلمة تانية بيترفض', () => {
  for (const word of ['delete', 'DELETE!', 'احذف', ' DELETE ME ', 'DELET']) {
    assert.equal(validateDeleteRequest({ password: 'x', confirm: word }).ok, false, word);
  }
});

test('مسافات حوالين DELETE مقبولة', () => {
  assert.equal(validateDeleteRequest({ password: 'x', confirm: '  DELETE  ' }).ok, true);
});

test('كلمة مرور فاضية بترفض', () => {
  for (const password of ['', undefined, null]) {
    const result = validateDeleteRequest({ password, confirm: 'DELETE' });
    assert.equal(result.ok, false);
    assert.match(result.message, /كلمة المرور/);
  }
});

test('طلب سليم بيعدي', () => {
  assert.deepEqual(validateDeleteRequest({ password: 'secret123', confirm: 'DELETE' }), { ok: true });
});

test('مفيش فريق = مفيش منع', () => {
  assert.equal(teamBlockMessage([]), null);
  assert.equal(teamBlockMessage(null), null);
  assert.equal(teamBlockMessage(undefined), null);
});

test('فريق واحد أو أكتر بيمنعوا الحذف وبيتسمّوا في الرسالة', () => {
  assert.match(teamBlockMessage([{ name: 'BATU A' }]), /BATU A/);
  const message = teamBlockMessage([{ name: 'BATU A' }, { name: 'Cairo Owls' }]);
  assert.match(message, /BATU A/);
  assert.match(message, /Cairo Owls/);
});

test('فرق من غير اسم مبتضيفش فاضي في الرسالة', () => {
  assert.equal(teamBlockMessage([{ name: '' }, {}]), null);
});
