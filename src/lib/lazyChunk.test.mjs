import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldReloadAfterChunkError } from './lazyChunk.js';

test('first chunk failure reloads', () => {
  assert.equal(shouldReloadAfterChunkError(null), true);
  assert.equal(shouldReloadAfterChunkError(''), true);
});

test('a reload within ten seconds does not reload again', () => {
  const now = 1_000_000;
  assert.equal(shouldReloadAfterChunkError(now - 3000, now), false);
});

test('a much older reload may retry once more', () => {
  const now = 1_000_000;
  assert.equal(shouldReloadAfterChunkError(now - 60000, now), true);
});

test('lazyWithRetry returns a real React.lazy component, not a bare function', async () => {
  const { lazyWithRetry } = await import('./lazyChunk.js');
  const Comp = lazyWithRetry(() => Promise.resolve({ default: () => null }));
  // React.lazy بيحط علامة $$typeof على الكومبوننت؛ الدالة العادية مالهاش.
  assert.ok(Comp && typeof Comp === 'object' && Comp.$$typeof, 'expected a React.lazy component');
});
