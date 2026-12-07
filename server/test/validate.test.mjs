// الإعدادات بتيجي من test/env.test عبر --env-file (شوف scripts.test في package.json)

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parse,
  submissionSchema,
  reviewSchema,
  registerSchema,
  paginationSchema,
  problemFilterSchema,
} from '../src/lib/validate.js';

const uuid = '11111111-1111-4111-8111-111111111111';

test('التسليم الصالح بيعدي', () => {
  const body = parse(submissionSchema, {
    problem_id: uuid,
    language: 'cpp',
    code: 'int main(){return 0;}',
  });
  assert.equal(body.language, 'cpp');
});

test('حقول verdict/points من العميل بتتشال', () => {
  const body = parse(submissionSchema, {
    problem_id: uuid,
    language: 'cpp',
    code: 'int main(){return 0;}',
    verdict: 'accepted',
    points: 9999,
    user_id: '22222222-2222-4222-8222-222222222222',
  });
  assert.equal(body.verdict, undefined);
  assert.equal(body.points, undefined);
  assert.equal(body.user_id, undefined);
});

test('لغة غير مدعومة بتترفض', () => {
  assert.throws(() => parse(submissionSchema, { problem_id: uuid, language: 'brainfuck', code: 'x' }));
});

test('كود فيه بايت صفري بيترفض', () => {
  assert.throws(() => parse(submissionSchema, { problem_id: uuid, language: 'cpp', code: 'int\0main' }));
});

test('كود أكبر من الحد بيترفض', () => {
  const big = 'a'.repeat(70000);
  assert.throws(() => parse(submissionSchema, { problem_id: uuid, language: 'cpp', code: big }));
});

test('problem_id لازم يكون UUID', () => {
  assert.throws(() => parse(submissionSchema, { problem_id: 'p1', language: 'cpp', code: 'x' }));
});

test('المراجعة: التقييم من 1 لـ 5 بس', () => {
  assert.throws(() => parse(reviewSchema, { submission_id: uuid, comment: 'تمام', rating: 0 }));
  assert.throws(() => parse(reviewSchema, { submission_id: uuid, comment: 'تمام', rating: 6 }));
  const ok = parse(reviewSchema, { submission_id: uuid, comment: 'تمام', rating: 5 });
  assert.equal(ok.rating, 5);
});

test('الباسورد الضعيف بيترفض', () => {
  assert.throws(() => parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: '12345678' }));
  assert.throws(() => parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: 'short' }));
  assert.throws(() => parse(registerSchema, { name: 'معتز', email: 'not-an-email', password: 'longenough1' }));
  const ok = parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: 'longenough1' });
  assert.equal(ok.email, 'a@b.co');
});

test('الدور من التسجيل: student أو coach بس، وadmin مرفوض', () => {
  const base = { name: 'معتز', email: 'a@b.co', password: 'longenough1' };
  assert.equal(parse(registerSchema, { ...base, role: 'student' }).role, 'student');
  assert.equal(parse(registerSchema, { ...base, role: 'coach' }).role, 'coach');
  assert.equal(parse(registerSchema, base).role, 'student', 'الافتراضي طالب');
  assert.throws(() => parse(registerSchema, { ...base, role: 'admin' }), /مشكلة/);
});

test('الـ handle بصيغة محددة', () => {
  assert.throws(() => parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: 'longenough1', handle: 'أحمد' }));
  const ok = parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: 'longenough1', handle: 'ahmed_99' });
  assert.equal(ok.handle, 'ahmed_99');
});

test('الباجينيشن: قيم افتراضية وحد أقصى', () => {
  assert.deepEqual(parse(paginationSchema, {}), { limit: 20, offset: 0 });
  assert.equal(parse(paginationSchema, { limit: '100' }).limit, 100);
  assert.throws(() => parse(paginationSchema, { limit: '500' }));
  assert.throws(() => parse(paginationSchema, { offset: '-1' }));
});

test('فلتر المسائل: صعوبة محددة', () => {
  assert.equal(parse(problemFilterSchema, { difficulty: 'Hard' }).difficulty, 'Hard');
  assert.throws(() => parse(problemFilterSchema, { difficulty: 'Impossible' }));
});
