import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCallBudget,
  createResourcesCache,
  parseSerpApi,
  ResourcesUnavailable,
  SERPAPI_TIMEOUT_MS,
  TOPIC_QUERIES_AR,
  normalizeLang,
  searchResources,
  TOPIC_QUERIES,
} from '../src/lib/resources.js';

const payload = {
  organic_results: [
    { title: 'Dynamic Programming — A Complete Guide', link: 'https://cp-algorithms.com/dp/intro.html', snippet: 'Intro to DP' },
    { title: 'DP tutorial part 2', link: 'https://www.cp-algorithms.com/dp/more.html', snippet: 'same host' },
    { title: 'DP problem solution walkthrough', link: 'https://example.com/solution', snippet: 'gives the answer' },
    { title: 'DP Editorial', link: 'https://editorial.example.org/dp', snippet: 'editorial' },
    { title: 'GeeksforGeeks DP', link: 'https://www.geeksforgeeks.org/dynamic-programming/', snippet: 'GFG' },
    { title: 'not a link', link: '', snippet: '' },
  ],
};

test('parseSerpApi: بياخد نتايج مفيدة بس (عنوان + لينك + مصدر)', () => {
  const items = parseSerpApi(payload);
  assert.equal(items.length, 2);
  assert.equal(items[0].source, 'cp-algorithms.com');
  assert.equal(items[1].source, 'geeksforgeeks.org');
});

test('parseSerpApi: بيشيل أي حاجة شكلها حل أو editorial', () => {
  const items = parseSerpApi(payload);
  assert.ok(!items.some((i) => /solution|editorial/i.test(`${i.title} ${i.link}`)));
});

test('parseSerpApi: نفس الدومين مش بيتكرر', () => {
  const items = parseSerpApi(payload);
  assert.equal(new Set(items.map((i) => i.source)).size, items.length);
});

test('parseSerpApi: رد مش متوقع بيرجع فاضي مش بيرمي', () => {
  assert.deepEqual(parseSerpApi(null), []);
  assert.deepEqual(parseSerpApi({ organic_results: 'nope' }), []);
});

test('الكاش: نفس الموضوع مش بيستهلك بحث تاني', async () => {
  const cache = createResourcesCache();
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return { ok: true, json: async () => payload };
  };
  const first = await searchResources({ topic: 'DP', apiKey: 'k'.repeat(20), fetchImpl, cache });
  const second = await searchResources({ topic: 'DP', apiKey: 'k'.repeat(20), fetchImpl, cache });
  assert.equal(calls, 1);
  assert.equal(first.cached, false);
  assert.equal(second.cached, true);
  assert.deepEqual(first.items, second.items);
});

test('الكاش: بينتهي بعد الـ ttl', async () => {
  const cache = createResourcesCache({ ttlMs: 1000 });
  cache.set('DP', [{ title: 'a', link: 'https://a.example', source: 'a.example', snippet: '' }], 0);
  assert.equal(cache.get('DP', 500)?.length, 1);
  assert.equal(cache.get('DP', 5000), null);
});

test('مفتاح ناقص → not_configured من غير أي نداء', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return { ok: true, json: async () => payload };
  };
  await assert.rejects(
    () => searchResources({ topic: 'DP', apiKey: '', fetchImpl, cache: createResourcesCache() }),
    (err) => err instanceof ResourcesUnavailable && err.code === 'not_configured',
  );
  assert.equal(calls, 0);
});

test('موضوع مش معروف → unknown_topic', async () => {
  await assert.rejects(
    () => searchResources({ topic: 'Quantum', apiKey: 'k'.repeat(20), fetchImpl: async () => ({}) }),
    (err) => err.code === 'unknown_topic',
  );
});

test('السقف: بعد ما يخلص بيرمي quota_exhausted من غير نداء', async () => {
  const budget = createCallBudget({ maxCalls: 1 });
  const fetchImpl = async () => ({ ok: true, json: async () => payload });
  const cache = createResourcesCache();
  await searchResources({ topic: 'DP', apiKey: 'k'.repeat(20), fetchImpl, cache, budget });
  await assert.rejects(
    () => searchResources({ topic: 'Graphs', apiKey: 'k'.repeat(20), fetchImpl, cache, budget }),
    (err) => err.code === 'quota_exhausted',
  );
  assert.equal(budget.used, 1);
});

test('رد SerpApi بمفتاح غلط → bad_key', async () => {
  await assert.rejects(
    () => searchResources({ topic: 'DP', apiKey: 'k'.repeat(20), fetchImpl: async () => ({ ok: false, status: 401 }) }),
    (err) => err.code === 'bad_key',
  );
});

test('رد SerpApi برسالة كوتة → quota_exhausted', async () => {
  await assert.rejects(
    () =>
      searchResources({
        topic: 'DP',
        apiKey: 'k'.repeat(20),
        fetchImpl: async () => ({ ok: true, json: async () => ({ error: 'You have run out of searches.' }) }),
      }),
    (err) => err.code === 'quota_exhausted',
  );
});

test('كل موضوع في المنصة له كويري بحث', () => {
  for (const topic of ['DP', 'Graphs', 'Greedy', 'Data Structures', 'Strings', 'Math', 'Binary Search', 'Geometry']) {
    assert.equal(typeof TOPIC_QUERIES[topic], 'string');
    assert.ok(TOPIC_QUERIES[topic].length > 10);
  }
});

test('مفيش مفتاح بيتسرب في رسالة الخطأ', async () => {
  const secret = 'super-secret-key-123456';
  await assert.rejects(
    () =>
      searchResources({
        topic: 'DP',
        apiKey: secret,
        fetchImpl: async () => {
          throw new Error(`boom for key ${secret}`);
        },
      }),
    (err) => !String(err.message).includes(secret),
  );
});

test('سقف وقت SerpApi ٢٥ ثانية (كان ٨ وبيقطع الردود البطيئة)', () => {
  assert.equal(SERPAPI_TIMEOUT_MS, 25000);
});

test('normalizeLang: عربي/إنجليزي بس، وأي حاجة تانية بترجع en', () => {
  assert.equal(normalizeLang('ar'), 'ar');
  assert.equal(normalizeLang('AR'), 'ar');
  assert.equal(normalizeLang('en'), 'en');
  assert.equal(normalizeLang('fr'), 'en');
  assert.equal(normalizeLang(''), 'en');
  assert.equal(normalizeLang(undefined), 'en');
});

test('كل موضوع له كويري عربي', () => {
  for (const topic of Object.keys(TOPIC_QUERIES_AR)) {
    assert.ok(TOPIC_QUERIES_AR[topic].length > 8);
  }
});

test('الكاش بيفرّق بين العربي والإنجليزي', async () => {
  const cache = createResourcesCache();
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return { ok: true, json: async () => ({ organic_results: [{ title: 'T', link: `https://x.example/${calls.length}`, snippet: '' }] }) };
  };
  await searchResources({ topic: 'DP', apiKey: 'k'.repeat(20), fetchImpl, cache, lang: 'en' });
  await searchResources({ topic: 'DP', apiKey: 'k'.repeat(20), fetchImpl, cache, lang: 'ar' });
  assert.equal(calls.length, 2);
  assert.ok(cache.get('DP:en'));
  assert.ok(cache.get('DP:ar'));
});

test('البحث العربي بيبعت hl=ar وgl=eg', async () => {
  let seen = '';
  const fetchImpl = async (url) => {
    seen = url;
    return { ok: true, json: async () => ({ organic_results: [] }) };
  };
  await searchResources({ topic: 'Graphs', apiKey: 'k'.repeat(20), fetchImpl, cache: createResourcesCache(), lang: 'ar' });
  assert.match(seen, /hl=ar/);
  assert.match(seen, /gl=eg/);
  assert.match(decodeURIComponent(seen), /خوارزميات/);
});
