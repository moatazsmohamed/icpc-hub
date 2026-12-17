import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { feedState } from './feedState.js';

test('feedState: الأربع حالات', () => {
  assert.equal(feedState({ loading: true }), 'loading');
  assert.equal(feedState({ error: new Error('502') }), 'error');
  assert.equal(feedState({ items: [] }), 'empty');
  assert.equal(feedState({ items: [{ id: 1 }] }), 'ready');
});

test('feedState: فشل الطلب مش «فاضي» حتى لو القايمة فاضية', () => {
  assert.equal(feedState({ error: new Error('network'), items: [] }), 'error');
});

test('صفحة المجتمع ما بتبلعش خطأ النقاشات', () => {
  const src = readFileSync(new URL('../pages/Community.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(
    src,
    /communityRecentPosts\(\{ limit: 6 \}\)\.catch\(/,
    'الخطأ لسه بيتبلع في قايمة فاضية — الصفحة هتقول «مفيش نقاشات» والـAPI واقع',
  );
  assert.match(src, /recentError/, 'الصفحة لازم تعرف إن الفيد فشل');
});
