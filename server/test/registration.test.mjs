/**
 * اختبارات التسجيل.
 *
 * الثغرة الأصلية: email_confirm: true (الحساب بيفتح على طول)، و role جاي من
 * العميل (z.enum(['student','coach']))، ومفيش حد على /register، ورسالة 409
 * بتقول "الإيميل ده مسجّل بالفعل" (كشف الإيميلات المسجلة).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCreateUserPayload, registerResponseBody, REGISTER_ACCEPTED_MESSAGE } from '../src/lib/registration.js';
import { parse, registerSchema } from '../src/lib/validate.js';

const base = { name: 'معتز', email: 'moataz@icpc.test', password: 'longenough1' };

test('role اللي جاي من العميل بيتشال في الفاليديشن', () => {
  const body = parse(registerSchema, { ...base, role: 'coach' });
  assert.equal(body.role, undefined);
});

test('الطلب لـ Supabase بيحط student مهما بعت العميل', () => {
  const body = parse(registerSchema, { ...base, role: 'coach' });
  const payload = buildCreateUserPayload(body);
  assert.equal(payload.user_metadata.role, 'student');
});

test('الحساب مش بيتأكد تلقائيًا (email_confirm = false)', () => {
  const payload = buildCreateUserPayload(parse(registerSchema, base));
  assert.equal(payload.email_confirm, false);
});

test('الرد واحد ومفيهوش أي تفاصيل عن وجود الإيميل', () => {
  const body = registerResponseBody();
  assert.deepEqual(Object.keys(body), ['message']);
  assert.equal(body.message, REGISTER_ACCEPTED_MESSAGE);
  assert.ok(!/مسجّل|already/i.test(body.message), 'الرسالة بتقول إن الإيميل مستخدم');
});

test('الحقول الغريبة في الـ body مش بتوصل لـ Supabase', () => {
  const body = parse(registerSchema, { ...base, email_confirm: true, role: 'admin', points: 500 });
  const payload = buildCreateUserPayload(body);
  assert.equal(payload.email_confirm, false);
  assert.equal(payload.user_metadata.role, 'student');
  assert.equal(payload.user_metadata.points, undefined);
  assert.equal(payload.points, undefined);
});
