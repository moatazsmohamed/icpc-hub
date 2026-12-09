import test from 'node:test';
import assert from 'node:assert/strict';

import { register } from './endpoints.js';

/**
 * عقد التسجيل الجديد: الحساب بيبدأ student دايمًا. الواجهة مابتبعتش
 * حقل role أصلًا (حتى لو المتصل عدّاه)، ودور المدرب بيتم بطلب من
 * الملف الشخصي وموافقة الأدمن — محدش يرقّي نفسه من التسجيل.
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

test('التسجيل مابيتبعتش حقل role أبدًا — حتى لو المتصل عدّاه', async () => {
  const stub = stubFetch(accepted);
  try {
    const result = await register({
      email: 'coach@uni.edu.eg',
      password: 'a-long-password',
      name: 'مدرب',
      role: 'coach',
      remember: false,
    });
    assert.equal(stub.calls.length, 1);
    assert.match(stub.calls[0].url, /\/api\/auth\/register$/);
    assert.equal('role' in stub.calls[0].body, false);
    assert.equal(result.needsEmailConfirmation, true);
  } finally {
    stub.restore();
  }
});

test('تسجيل طالب عادي كمان من غير role', async () => {
  const stub = stubFetch(accepted);
  try {
    await register({ email: 'student@uni.edu.eg', password: 'a-long-password', name: 'طالب' });
    assert.equal(stub.calls.length, 1);
    assert.equal('role' in stub.calls[0].body, false);
  } finally {
    stub.restore();
  }
});

test('خطأ السيرفر بيعدي زي ما هو من غير إعادة محاولة', async () => {
  const stub = stubFetch(() => json(500, { error: { message: 'السيرفر وقع' } }));
  try {
    await assert.rejects(() =>
      register({ email: 'x@uni.edu.eg', password: 'a-long-password', name: 'x' }),
    );
    assert.equal(stub.calls.length, 1);
  } finally {
    stub.restore();
  }
});
