/**
 * اللوج ممنوع يخرّج أي سر. الاختبار ده بيثبت إن التنضيف شغال على كل الأشكال
 * اللي بتوصلنا فعلًا: جسم طلب فيه باسورد، هيدر Authorization، توكنات جلسة،
 * وحاجات متداخلة جوه أوبجكت/أراي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { log, redact } from '../src/lib/logger.js';

test('المفاتيح السرية بتتشال من أول مستوى', () => {
  const out = redact({
    password: 'hunter2',
    token: 'abc',
    authorization: 'Bearer xyz',
    access_token: 'a',
    refresh_token: 'r',
    email: 'a@b.c',
  });
  for (const key of ['password', 'token', 'authorization', 'access_token', 'refresh_token']) {
    assert.equal(out[key], '[redacted]', `${key} لازم يتشال`);
  }
  assert.equal(out.email, 'a@b.c', 'الحقول العادية تفضل زي ما هي');
});

test('التنضيف بيمشي جوه الأوبجكت والأراي المتداخلة', () => {
  const out = redact({
    session: { access_token: 'aaa', refresh_token: 'rrr', expires_at: 123 },
    list: [{ password: 'p' }, { ok: true }],
  });
  assert.equal(out.session.access_token, '[redacted]');
  assert.equal(out.session.refresh_token, '[redacted]');
  assert.equal(out.session.expires_at, 123);
  assert.equal(out.list[0].password, '[redacted]');
  assert.equal(out.list[1].ok, true);
});

test('الأوبجكت المتداخل أكتر من 4 مستويات بيتقصّر', () => {
  const deep = { a: { b: { c: { d: { e: { f: 'secret-deep' } } } } } };
  assert.equal(JSON.stringify(redact(deep)).includes('secret-deep'), false);
  assert.match(JSON.stringify(redact(deep)), /\[deep\]/);
});

test('النص الطويل بيتقصّر عند 500 حرف', () => {
  const out = redact({ body: 'x'.repeat(900) });
  assert.equal(out.body.length, 501, '500 حرف + علامة القص');
  assert.ok(out.body.endsWith('…'));
  // `code` نفسه من المفاتيح السرية (كود الطالب) فلازم يتشال بالكامل
  assert.equal(redact({ code: 'print(1)' }).code, '[redacted]');
});

test('الأراي بتتقصّر عند 20 عنصر', () => {
  const out = redact({ items: Array.from({ length: 50 }, (_, i) => i) });
  assert.equal(out.items.length, 20);
});

test('log.warn بيطبع سطر JSON منضّف ومفيهوش السر', () => {
  const lines = [];
  const original = console.warn;
  console.warn = (line) => lines.push(line);
  try {
    log.warn('test.event', { request_id: 'r1', password: 'super-secret', nested: { token: 'tok' } });
  } finally {
    console.warn = original;
  }
  assert.equal(lines.length, 1);
  assert.equal(lines[0].includes('super-secret'), false);
  assert.equal(lines[0].includes('"tok"'), false);
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.event, 'test.event');
  assert.equal(parsed.request_id, 'r1');
  assert.equal(parsed.password, '[redacted]');
  assert.equal(parsed.nested.token, '[redacted]');
});
