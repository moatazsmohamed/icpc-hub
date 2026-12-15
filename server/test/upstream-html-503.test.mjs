import test from 'node:test';
import assert from 'node:assert/strict';

import { errorHandler, classifyError } from '../src/lib/errors.js';

/**
 * الخدمة اللي تحت (Supabase/PostgREST أو وسيط زي Cloudflare) بترجّع أحيانًا
 * صفحة HTML بدل JSON لما تقع. قبل كده كان ده بيطلع 500 «حصل خطأ في السيرفر»
 * ويروح Sentry كأنه عيب في الكود (ICPC-HUB-7). المطلوب دلوقتي: 503 مفهومة،
 * ومن غير أي أثر لنص الصفحة في الرد.
 */

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(key, value) {
      this.headers[key] = value;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function withQuietLog(fn) {
  const originalError = console.error;
  const originalWarn = console.warn;
  console.error = () => {};
  console.warn = () => {};
  try {
    return fn();
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
}

test('رد HTML من الخدمة اللي تحت بيتبعت للعميل 503 مفهومة مش 500', () => {
  const err = new Error(
    '<!DOCTYPE html><html><head><title>522 Connection timed out</title></head><body>error code: 522</body></html>',
  );
  const res = fakeRes();

  withQuietLog(() =>
    errorHandler(err, { id: 'req-html', method: 'GET', path: '/api/contests' }, res, () => {}),
  );

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error.code, 'upstream_unavailable');
  assert.equal(res.body.error.message, 'خدمة البيانات مش متاحة دلوقتي، جرّب تاني بعد شوية');
  assert.equal(res.body.error.request_id, 'req-html');
  assert.doesNotMatch(JSON.stringify(res.body), /DOCTYPE|<html|522|Cloudflare/i);
});

test('صفحة HTML بأحرف كبيرة أو بمسافة في الأول بتتعرف برضه', () => {
  for (const message of ['  <HTML><body>bad gateway</body></HTML>', '\n<!doctype html><p>oops']) {
    const { status, code } = classifyError(new Error(message));
    assert.equal(status, 503);
    assert.equal(code, 'upstream_unavailable');
  }
});

test('رسالة بتبدأ بـ < لكنها مش صفحة HTML بتفضل خطأ سيرفر عادي', () => {
  const err = new Error('<invalid input syntax for type uuid>');
  const res = fakeRes();

  withQuietLog(() =>
    errorHandler(err, { id: 'req-2', method: 'GET', path: '/api/problems' }, res, () => {}),
  );

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.error.code, 'internal_error');
});

test('أخطاء التطبيق العادية زي ما هي', () => {
  const err = new Error('fetch failed: getaddrinfo ENOTFOUND test.supabase.co');
  const { status, code, message } = classifyError(err);
  assert.equal(status, 500);
  assert.equal(code, 'internal_error');
  assert.equal(message, 'حصل خطأ في السيرفر');
});
