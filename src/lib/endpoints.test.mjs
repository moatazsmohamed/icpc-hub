import test from 'node:test';
import assert from 'node:assert/strict';

import { register } from './endpoints.js';

/** يستبدل fetch طول الاختبار ويرجّعه زي ما كان. */
function stubFetch(handler) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  return () => {
    globalThis.fetch = original;
  };
}

const jsonResponse = (status, payload) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(payload),
});

test('register: رد 202 من غير جلسة = محتاج تأكيد إيميل، ومفيش دور في الـ body', async () => {
  let sent = null;
  const restore = stubFetch(async (url, options) => {
    sent = { url, body: JSON.parse(options.body) };
    return jsonResponse(202, {
      message: 'لو الإيميل ده مش مستخدم قبل كده، الحساب اتعمل وبقى شغال من دلوقتي. بعتنالك رسالة تأكيد — لو أكدت الإيميل هيختفي بادج «غير مؤكد» من حسابك.',
    });
  });

  try {
    const result = await register({
      email: 'student@cis.asu.edu.eg',
      password: '1234567890',
      name: 'طالب',
      role: 'coach',
    });

    assert.equal(result.needsEmailConfirmation, true);
    assert.match(result.message, /تأكيد/);
    assert.equal('session' in result, false);
    assert.equal('user' in result, false);
    assert.equal(sent.url.endsWith('/api/auth/register'), true);
    // عقد التسجيل الحالي: الحساب بيبدأ student دايمًا والسيرفر بيفرض ده —
    // الواجهة مابتبعتش role أصلًا حتى لو المتصل عدّاه (شوف registerRole.test.mjs).
    assert.equal('role' in sent.body, false, 'مفيش حقل دور في طلب التسجيل');
    assert.deepEqual(Object.keys(sent.body).sort(), ['email', 'name', 'password']);
  } finally {
    restore();
  }
});

test('register: رسالة افتراضية واضحة لو السيرفر مابعتش رسالة', async () => {
  const restore = stubFetch(async () => jsonResponse(202, {}));

  try {
    const result = await register({ email: 'a@b.edu.eg', password: '1234567890', name: 'أ' });
    assert.equal(result.needsEmailConfirmation, true);
    assert.match(result.message, /إيميل تأكيد/);
    assert.match(result.message, /سجّل الدخول/);
  } finally {
    restore();
  }
});

test('register: لو الرد فيه جلسة بيرجعها مع البروفايل', async () => {
  const calls = [];
  const restore = stubFetch(async (url) => {
    calls.push(url);
    if (url.endsWith('/api/auth/register')) {
      return jsonResponse(201, { session: { access_token: 't1', refresh_token: 'r1' } });
    }
    if (url.endsWith('/api/auth/me')) {
      return jsonResponse(200, { user: { id: 'u1', role: 'student' } });
    }
    throw new Error(`نداء غير متوقع: ${url}`);
  });

  try {
    const result = await register({ email: 'a@b.edu.eg', password: '1234567890', name: 'أ' });
    assert.equal(result.needsEmailConfirmation, false);
    assert.equal(result.session.access_token, 't1');
    assert.equal(result.user.role, 'student');
    assert.equal(calls.length, 2);
  } finally {
    restore();
  }
});
