import test from 'node:test';
import assert from 'node:assert/strict';

import { prefetchPages, shouldPrefetch } from './prefetch.js';

const ok = () => Promise.resolve({ default: () => null });

test('توفير البيانات أو شبكة 2G بتلغي التسخين', () => {
  assert.equal(shouldPrefetch(null), true);
  assert.equal(shouldPrefetch({ saveData: true, effectiveType: '4g' }), false);
  assert.equal(shouldPrefetch({ saveData: false, effectiveType: 'slow-2g' }), false);
  assert.equal(shouldPrefetch({ saveData: false, effectiveType: '2g' }), false);
  assert.equal(shouldPrefetch({ saveData: false, effectiveType: '3g' }), true);
  assert.equal(shouldPrefetch({ saveData: false, effectiveType: '4g' }), true);

  let calls = 0;
  const pages = [() => { calls += 1; return ok(); }];
  assert.equal(prefetchPages({ pages, connection: { saveData: true } }), 0);
  assert.equal(calls, 0, 'مع Save-Data مفيش أي طلب');
});

test('كل صفحة بتتطلب مرة واحدة، وفشل صفحة مايوقفش الباقي', async () => {
  const requested = [];
  const pages = [
    () => { requested.push('a'); return ok(); },
    () => { requested.push('b'); return Promise.reject(new Error('chunk down')); },
    () => { requested.push('c'); return ok(); },
  ];

  const errors = [];
  assert.equal(prefetchPages({ pages, connection: null, onError: (e) => errors.push(e.message) }), 3);
  assert.deepEqual(requested, ['a', 'b', 'c']);

  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(errors, ['chunk down'], 'الفشل بيتسجل ومابيرميش');
});

test('لو الطلب نفسه بيرمي، التسخين بيكمّل', () => {
  const errors = [];
  const pages = [
    () => {
      throw new Error('blocked');
    },
    ok,
  ];
  const started = prefetchPages({ pages, connection: null, onError: (e) => errors.push(e.message) });
  assert.equal(started, 1);
  assert.deepEqual(errors, ['blocked']);
});
