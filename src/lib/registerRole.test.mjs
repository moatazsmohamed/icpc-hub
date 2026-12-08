import test from 'node:test';
import assert from 'node:assert/strict';

import { register } from './endpoints.js';

/**
 * الدور المختار في صفحة الدخول لازم يوصل للسيرفر مع طلب التسجيل، ولو السيرفر
 * لسه مش بيعرف الحقل لازم التسجيل يكمّل بدل ما يفشل.
 */
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(handler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const call = {
      url: String(url),
      method: opts.method || 'GET',
      body: opts.body ? JSON.parse(opts.body) : undefined,
    };
    calls.push(call);
    return handler(call, calls.length);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

const accepted = () => json(202, { message: 'اتعمل حسابك وهيوصلك إيميل تأكيد' });

test('الدور المختار بيتبعت في body التسجيل', async () => {
  const stub = stubFetch(accepted);
  try {
    const result = await register({
      email: 'coach@uni.edu.eg',
      password: 'a-long-password',
      name: 'مدرب',
      role: 'coach',
    });
    assert.equal(stub.calls.length, 1);
    assert.match(stub.calls[0].url, /\/api\/auth\/register$/);
    assert.equal(stub.calls[0].body.role, 'coach');
    assert.equal(result.needsEmailConfirmation, true);
  } finally {
    stub.restore();
  }
});

test('من غير دور مفيش حقل role في الطلب', async () => {
  const stub = stubFetch(accepted);
  try {
    await register({ email: 'student@uni.edu.eg', password: 'a-long-password', name: 'طالب' });
    assert.equal(stub.calls.length, 1);
    assert.equal('role' in stub.calls[0].body, false);
  } finally {
    stub.restore();
  }
});

test('لو السيرفر رفض حقل الدور بنعيد من غيره والتسجيل بيكمّل', async () => {
  const stub = stubFetch((call, n) =>
    n === 1
      ? json(400, { error: { message: 'حقل role مش معروف', code: 'validation_error' } })
      : accepted(),
  );
  try {
    const result = await register({
      email: 'coach@uni.edu.eg',
      password: 'a-long-password',
      name: 'مدرب',
      role: 'coach',
    });
    assert.equal(stub.calls.length, 2);
    assert.equal(stub.calls[0].body.role, 'coach');
    assert.equal('role' in stub.calls[1].body, false);
    assert.equal(result.needsEmailConfirmation, true);
  } finally {
    stub.restore();
  }
});

test('خطأ تاني مش بيتبعت تاني', async () => {
  const stub = stubFetch(() => json(500, { error: { message: 'السيرفر وقع' } }));
  try {
    await assert.rejects(() =>
      register({ email: 'x@uni.edu.eg', password: 'a-long-password', name: 'x', role: 'coach' }),
    );
    assert.equal(stub.calls.length, 1);
  } finally {
    stub.restore();
  }
});
