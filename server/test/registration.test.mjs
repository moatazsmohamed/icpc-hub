/**
 * اختبارات التسجيل.
 *
 * القواعد الحالية (بعد قرار اختيار الدور):
 *   • التسجيل بياخد student أو coach بس، والقيمة الافتراضية student.
 *   • 'admin' مستحيل يجي من العميل — 400 قبل ما الطلب يوصل لـ Supabase،
 *     وTrigger handle_new_user بيعيد نفس الفحص (شوف migration 0005).
 *   • email_confirm: false دايمًا — الحساب مابيفتحش غير بعد تأكيد الإيميل.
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

test('الدور الافتراضي طالب لما مفيش دور في الطلب', () => {
  const body = parse(registerSchema, base);
  assert.equal(body.role, 'student');
  assert.equal(buildCreateUserPayload(body).user_metadata.role, 'student');
});

test('التسجيل كمدرب بيعدي وبيروح Supabase كـ coach', () => {
  const body = parse(registerSchema, { ...base, role: 'coach' });
  assert.equal(body.role, 'coach');
  assert.equal(buildCreateUserPayload(body).user_metadata.role, 'coach');
});

test('التسجيل كطالب صريح بيفضل student', () => {
  const body = parse(registerSchema, { ...base, role: 'student' });
  assert.equal(buildCreateUserPayload(body).user_metadata.role, 'student');
});

test('admin مرفوض من التسجيل (400) قبل ما يوصل لأي حاجة', () => {
  assert.throws(() => parse(registerSchema, { ...base, role: 'admin' }), /مشكلة/);
});

test('أي دور برّه student/coach مرفوض', () => {
  for (const role of ['teacher', 'ADMIN', 'root', '', 1, null]) {
    assert.throws(() => parse(registerSchema, { ...base, role }), /مشكلة/, `لازم يرفض ${JSON.stringify(role)}`);
  }
});

test('الحساب مش بيتأكد تلقائيًا (email_confirm = false)', () => {
  for (const role of ['student', 'coach']) {
    const payload = buildCreateUserPayload(parse(registerSchema, { ...base, role }));
    assert.equal(payload.email_confirm, false);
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
  assert.equal(payload.email_confirm, false);
  assert.equal(payload.user_metadata.role, 'coach');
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
