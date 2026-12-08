import test from 'node:test';
import assert from 'node:assert/strict';
import { remember, clearMicroCache, microCacheSize } from '../src/lib/microCache.js';

test('الطلبات المتزامنة بتتحسب مرة واحدة', async () => {
  clearMicroCache();
  let calls = 0;
  const work = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 30));
    return { n: calls };
  };
  const results = await Promise.all([remember('k', work), remember('k', work), remember('k', work)]);
  assert.equal(calls, 1);
  assert.deepEqual(results, [{ n: 1 }, { n: 1 }, { n: 1 }]);
});

test('النتيجة بتتخزن لحد ما الوقت يخلص', async () => {
  clearMicroCache();
  let calls = 0;
  const work = async () => {
    calls += 1;
    return calls;
  };
  assert.equal(await remember('a', work, { ttlMs: 50 }), 1);
  assert.equal(await remember('a', work, { ttlMs: 50 }), 1);
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(await remember('a', work, { ttlMs: 50 }), 2);
});

test('المفاتيح المختلفة مابتشاركش النتيجة', async () => {
  clearMicroCache();
  assert.equal(await remember('x', async () => 'x-value'), 'x-value');
  assert.equal(await remember('y', async () => 'y-value'), 'y-value');
});

test('الفشل مابيتخزنش والطلب اللي بعده بيحاول تاني', async () => {
  clearMicroCache();
  let calls = 0;
  await assert.rejects(
    remember('bad', async () => {
      calls += 1;
      throw new Error('boom');
    }),
  );
  const ok = await remember('bad', async () => {
    calls += 1;
    return 'ok';
  });
  assert.equal(ok, 'ok');
  assert.equal(calls, 2);
});

test('الحجم محدود والقديم بيتشال', async () => {
  clearMicroCache();
  for (let i = 0; i < 5; i += 1) await remember('k' + i, async () => i, { max: 2 });
  assert.equal(microCacheSize(), 2);
});
