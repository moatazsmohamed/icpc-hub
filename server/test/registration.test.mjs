/**
 * اختبارات التسجيل.
 *
 * القواعد الحالية:
 *   • التسجيل بيبدأ student دايمًا: أي role جاي من العميل بيتجاهل،
 *     وTrigger handle_new_user بيفرض نفس القاعدة (شوف migration 0008).
 *   • الترقية لـ coach/admin بأدمن بس من لوحة الإدارة (roleChange.js).
 *   • email_confirm: true دايمًا — الحساب بيفتح من أول لحظة (التأكيد اختياري).
 *   • الرد واحد في كل الحالات (مفيش كشف إن الإيميل مسجّل).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCreateUserPayload,
  buildSignupConfirmRequest,
  registerResponseBody,
  REGISTER_ACCEPTED_MESSAGE,
  SIGNUP_CONFIRMED_PATH,
} from '../src/lib/registration.js';
import { parse, registerSchema } from '../src/lib/validate.js';

const base = { name: 'معتز', email: 'moataz@icpc.test', password: 'longenough1' };

test('التسجيل بيبدأ طالب دايمًا', () => {
  const body = parse(registerSchema, base);
  assert.equal(buildCreateUserPayload(body).user_metadata.role, 'student');
});

test('محاولة التسجيل كمدرب بتتجاهل: الحساب بيبدأ student', () => {
  const body = parse(registerSchema, { ...base, role: 'coach' });
  assert.equal(buildCreateUserPayload(body).user_metadata.role, 'student');
});

test('التسجيل كطالب صريح بيفضل student', () => {
  const body = parse(registerSchema, { ...base, role: 'student' });
  assert.equal(buildCreateUserPayload(body).user_metadata.role, 'student');
});

test('admin من التسجيل مستحيل: أي دور جاي من العميل بيتجاهل', () => {
  for (const role of ['admin', 'teacher', 'ADMIN', 'root', '', 1, null]) {
    const payload = buildCreateUserPayload(parse(registerSchema, { ...base, role }));
    assert.equal(payload.user_metadata.role, 'student', `role=${JSON.stringify(role)} لازم يبقى student`);
  }
});

test('الحساب بيفتح فورًا (email_confirm = true) — التأكيد اختياري', () => {
  for (const role of ['student', 'coach']) {
    const payload = buildCreateUserPayload(parse(registerSchema, { ...base, role }));
    assert.equal(payload.email_confirm, true);
  }
});

test('الرد واحد ومفيهوش أي تفاصيل عن وجود الإيميل', () => {
  const body = registerResponseBody();
  assert.deepEqual(Object.keys(body), ['message']);
  assert.equal(body.message, REGISTER_ACCEPTED_MESSAGE);
  assert.ok(!/مسجّل|already/i.test(body.message), 'الرسالة بتقول إن الإيميل مستخدم');
});

test('الحقول الغريبة في الـ body مش بتوصل لـ Supabase', () => {
  const body = parse(registerSchema, { ...base, role: 'coach', email_confirm: true, points: 500, is_admin: true });
  const payload = buildCreateUserPayload(body);
  assert.equal(payload.email_confirm, true);
  assert.equal(payload.user_metadata.role, 'student');
  assert.equal(payload.user_metadata.points, undefined);
  assert.equal(payload.user_metadata.is_admin, undefined);
  assert.equal(payload.points, undefined);
});

test('بعد التسجيل بنطلب رسالة تأكيد الإيميل من Supabase', () => {
  const req = buildSignupConfirmRequest('student@uni.edu.eg', 'https://icpc-hub.vercel.app');
  assert.equal(req.type, 'signup');
  assert.equal(req.email, 'student@uni.edu.eg');
  assert.equal(req.options.emailRedirectTo, 'https://icpc-hub.vercel.app' + SIGNUP_CONFIRMED_PATH);
});

test('وجهة التأكيد هي صفحة الدخول بعلامة confirmed', () => {
  assert.equal(SIGNUP_CONFIRMED_PATH, '/login?confirmed=1');
});
