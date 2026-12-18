import test from 'node:test';
import assert from 'node:assert/strict';

import { listState } from './listState.js';

test('فشل الطلب مش «فاضية»', () => {
  assert.equal(listState({ failed: true, count: 0 }), 'failed');
  assert.equal(listState({ failed: false, count: 0 }), 'empty');
  assert.equal(listState({}), 'empty');
});

test('في عناصر = جاهزة، والفشل بيكسب لو الاتنين', () => {
  assert.equal(listState({ count: 2 }), 'ready');
  assert.equal(listState({ failed: true, count: 2 }), 'failed');
});
