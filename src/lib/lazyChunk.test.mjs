import test from 'node:test';
import assert from 'node:assert/strict';
import { markChunkReload, shouldReloadAfterChunkError } from './lazyChunk.js';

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

test('chunk recovery records one reload within the cooldown', () => {
  const entries = new Map();
  const browser = { sessionStorage: { getItem: (key) => entries.get(key), setItem: (key, value) => entries.set(key, value) } };
  assert.equal(markChunkReload(browser, 100000), true);
  assert.equal(markChunkReload(browser, 103000), false);
  assert.equal(markChunkReload(browser, 111000), true);
});

test('chunk recovery does not reload when storage is blocked or discards writes', () => {
  assert.equal(markChunkReload({ get sessionStorage() { throw new Error('blocked'); } }), false);
  assert.equal(markChunkReload({ sessionStorage: { getItem: () => null, setItem: () => {} } }), false);
});

test('lazyWithRetry returns a real React.lazy component, not a bare function', async () => {
  const { lazyWithRetry } = await import('./lazyChunk.js');
  const Comp = lazyWithRetry(() => Promise.resolve({ default: () => null }));
  // React.lazy بيحط علامة $$typeof على الكومبوننت؛ الدالة العادية مالهاش.
  assert.ok(Comp && typeof Comp === 'object' && Comp.$$typeof, 'expected a React.lazy component');
});

// حارس: أي ملف بيستخدم lazyWithRetry لازم يستوردها. نسيان الاستيراد مابيفشلش
// الـbuild (rollup بيسيبها global) وبينفجر على المستخدم بـ
// «ReferenceError: lazyWithRetry is not defined» جوه الصفحة.
test('every source file that calls lazyWithRetry imports it', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const root = new URL('../', import.meta.url).pathname;
  const offenders = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (/\.(js|jsx|mjs)$/.test(entry.name) && !entry.name.endsWith('.test.mjs')) {
        const text = await readFile(full, 'utf8');
        if (!/\blazyWithRetry\s*\(/.test(text)) continue;
        if (/export (function|const) lazyWithRetry/.test(text)) continue;
        if (!/import[^;\n]*lazyWithRetry/.test(text)) offenders.push(full.replace(root, ''));
      }
    }
  }
  await walk(root);
  assert.deepEqual(offenders, []);
});
