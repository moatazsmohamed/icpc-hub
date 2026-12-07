import test from 'node:test';
import assert from 'node:assert/strict';

import { forgotPasswordSchema, resetPasswordSchema } from '../src/lib/validate.js';

/**
 * اختبارات فاليديشن مسار استعادة كلمة المرور: نفس قواعد التسجيل، وأي مدخل
 * ناقص بيترفض قبل أي نداء لـ Supabase.
 */

test('forgotPasswordSchema بيقبل إيميل صحيح ويرفض أي حاجة تانية', () => {
  assert.equal(forgotPasswordSchema.safeParse({ email: 'student@uni.edu.eg' }).success, true);
  assert.equal(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success, false);
  assert.equal(forgotPasswordSchema.safeParse({}).success, false);
});

test('resetPasswordSchema بيرفض باسورد قصير أو فيه مسافات', () => {
  const base = { access_token: 'a'.repeat(32), refresh_token: 'b'.repeat(32) };
  assert.equal(resetPasswordSchema.safeParse({ ...base, password: 'short1234' }).success, false);
  assert.equal(resetPasswordSchema.safeParse({ ...base, password: 'has a space 123' }).success, false);
  assert.equal(resetPasswordSchema.safeParse({ ...base, password: 'GoodPassw0rd!' }).success, true);
});

test('resetPasswordSchema بيرفض توكنات ناقصة', () => {
  assert.equal(resetPasswordSchema.safeParse({ password: 'GoodPassw0rd!' }).success, false);
  assert.equal(
    resetPasswordSchema.safeParse({ access_token: 'short', refresh_token: 'b'.repeat(32), password: 'GoodPassw0rd!' })
      .success,
    false,
  );
});
