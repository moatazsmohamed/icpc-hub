import test from 'node:test';
import assert from 'node:assert/strict';

import { ApiError, badRequest, errorHandler, tooMany, unavailable } from '../src/lib/errors.js';

/**
 * الرد على العميل: 5xx = رسالة عامة + request_id بس. التفاصيل (stack، أسماء
 * هوستات، رسائل قاعدة البيانات) تفضل في اللوج.
 */
function fakeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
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

test('خطأ 500 مابيسرّبش stack ولا details، وبيرجع request_id', () => {
  const err = new TypeError('fetch failed: getaddrinfo ENOTFOUND test.supabase.co');
  err.details = {
    cause: 'Error: getaddrinfo ENOTFOUND test.supabase.co at GetAddrInfoReqWrap.onlookupall',
  };
  const res = fakeRes();

  withQuietLog(() =>
    errorHandler(err, { id: 'req-123', method: 'GET', path: '/api/problems' }, res, () => {}),
  );

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.error.code, 'internal_error');
  assert.equal(res.body.error.message, 'حصل خطأ في السيرفر');
  assert.equal(res.body.error.request_id, 'req-123');
  assert.equal('details' in res.body.error, false, 'details لازم تفضل في اللوج بس');
  assert.doesNotMatch(JSON.stringify(res.body), /ENOTFOUND|supabase|TypeError|at GetAddrInfo/);
});

test('خطأ 500 مبني على ApiError برضه مابيسرّبش تفاصيله', () => {
  const err = new ApiError(503, 'internal_error', 'upstream timeout', { host: 'db.internal' });
  const res = fakeRes();

  withQuietLog(() =>
    errorHandler(err, { id: 'req-9', method: 'POST', path: '/api/submissions' }, res, () => {}),
  );

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error.message, 'حصل خطأ في السيرفر');
  assert.equal('details' in res.body.error, false);
});

test('أخطاء 4xx لسه بترجع رسالتها وتفاصيلها', () => {
  const res = fakeRes();
  withQuietLog(() =>
    errorHandler(badRequest('البيانات ناقصة', { field: 'email' }), { id: 'r1', method: 'POST', path: '/api/auth/register' }, res, () => {}),
  );

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error.code, 'bad_request');
  assert.equal(res.body.error.message, 'البيانات ناقصة');
  assert.deepEqual(res.body.error.details, { field: 'email' });
  assert.equal(res.body.error.request_id, 'r1');
});

test('429 بترجع تفاصيلها (مش خطأ سيرفر)', () => {
  const res = fakeRes();
  withQuietLog(() =>
    errorHandler(tooMany('كترت الطلبات', { retry_after: 30 }), { id: 'r2', method: 'GET', path: '/api/x' }, res, () => {}),
  );

  assert.equal(res.statusCode, 429);
  assert.deepEqual(res.body.error.details, { retry_after: 30 });
});

test('503 معلّمة expose بتوصل رسالتها للعميل زي ما هي', () => {
  const res = fakeRes();
  const err = unavailable('judge_disabled', 'التصحيح مش متفعل على السيرفر ده لسه');
  withQuietLog(() => errorHandler(err, { id: 'req-9', method: 'POST', path: '/api/submissions' }, res, () => {}));
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error.code, 'judge_disabled');
  assert.equal(res.body.error.message, 'التصحيح مش متفعل على السيرفر ده لسه');
  assert.equal(res.body.error.details, undefined);
});

test('5xx من غير expose لسه رسالة عامة (مفيش تسريب)', () => {
  const res = fakeRes();
  const err = new ApiError(502, 'upstream_bad', 'DB host aws-1-eu-central-1.pooler.supabase.com refused');
  withQuietLog(() => errorHandler(err, { id: 'req-10', method: 'GET', path: '/api/x' }, res, () => {}));
  assert.equal(res.statusCode, 502);
  assert.equal(res.body.error.message, 'حصل خطأ في السيرفر');
});
