import test from 'node:test';
import assert from 'node:assert/strict';
import { createLinkChecker, inspectHtml, verifyItems } from '../src/lib/linkCheck.js';
import { searchResources, createResourcesCache } from '../src/lib/resources.js';

const page = (title, body = 'x'.repeat(600)) => `<html><head><title>${title}</title></head><body>${body}</body></html>`;

test('inspectHtml: صفحة سليمة → ok + العنوان الحقيقي', () => {
  const r = inspectHtml(page('Greedy Algorithms Tutorial'));
  assert.equal(r.ok, true);
  assert.equal(r.title, 'Greedy Algorithms Tutorial');
});

test('inspectHtml: صفحة فاضية → مش متأكدين (مش «ميت»)', () => {
  const r = inspectHtml('<html><head><title>x</title></head><body></body></html>');
  assert.equal(r.ok, null);
  assert.equal(r.reason, 'thin');
});

test('inspectHtml: صفحة 404 بعنوان واضح → ميت', () => {
  assert.equal(inspectHtml(page('404 Not Found')).ok, false);
  assert.equal(inspectHtml(page('Page not found')).ok, false);
});

test('بدون توكن: المفتش مقفول وبيتخطى بهدوء', async () => {
  const checker = createLinkChecker({ token: '' });
  assert.equal(checker.enabled, false);
  const r = await checker.check('https://example.com');
  assert.equal(r.ok, null);
  assert.equal(r.reason, 'disabled');
});

test('مع توكن: بينادي Browserless بالـurl ويرجّع النتيجة', async () => {
  let called = null;
  const checker = createLinkChecker({
    token: 'tok_1234567890',
    fetchImpl: async (url, opts) => {
      called = { url, body: JSON.parse(opts.body) };
      return { ok: true, status: 200, text: async () => page('Dynamic Programming Guide') };
    },
  });
  const r = await checker.check('https://cp-algorithms.com/dp');
  assert.equal(r.ok, true);
  assert.equal(r.title, 'Dynamic Programming Guide');
  assert.match(called.url, /\/content\?token=tok_1234567890/);
  assert.equal(called.body.url, 'https://cp-algorithms.com/dp');
});

test('مع توكن: 404 من المتصفح → ميت، و500 → مش متأكدين', async () => {
  const gone = createLinkChecker({ token: 'tok_1234567890', fetchImpl: async () => ({ ok: false, status: 404 }) });
  assert.equal((await gone.check('https://a.example')).ok, false);
  const broken = createLinkChecker({ token: 'tok_1234567890', fetchImpl: async () => ({ ok: false, status: 500 }) });
  assert.equal((await broken.check('https://a.example')).ok, null);
});

test('مع توكن: خطأ شبكة → مش متأكدين مش رمي', async () => {
  const checker = createLinkChecker({
    token: 'tok_1234567890',
    fetchImpl: async () => {
      throw new Error('boom');
    },
  });
  const r = await checker.check('https://a.example');
  assert.equal(r.ok, null);
  assert.equal(r.reason, 'error');
});

test('verifyItems: بيشيل اللينك الميت وبيحدّث عنوان الصفحة', async () => {
  const checker = { enabled: true, check: async (url) => (url.includes('dead') ? { ok: false } : { ok: true, title: 'Real Page Title From Browser' }) };
  const items = [
    { title: 'search title 1', link: 'https://ok.example/1', source: 'ok.example', snippet: '' },
    { title: 'search title 2', link: 'https://dead.example/2', source: 'dead.example', snippet: '' },
  ];
  const out = await verifyItems(items, checker, { limit: 5 });
  assert.equal(out.length, 1);
  assert.equal(out[0].title, 'Real Page Title From Browser');
  assert.equal(out[0].verified, true);
});

test('verifyItems: من غير مفتش مفتوح النتايج بترجع زي ما هي', async () => {
  const items = [{ title: 't', link: 'https://a.example', source: 'a.example', snippet: '' }];
  assert.deepEqual(await verifyItems(items, { enabled: false }), items);
  assert.deepEqual(await verifyItems(items, null), items);
});

test('searchResources: التحقق بيطبّق قبل تخزين الكاش', async () => {
  const cache = createResourcesCache();
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({
      organic_results: [
        { title: 'A', link: 'https://keep.example/a', snippet: '' },
        { title: 'B', link: 'https://dead.example/b', snippet: '' },
      ],
    }),
  });
  const verify = (items) => verifyItems(items, { enabled: true, check: async (u) => ({ ok: !u.includes('dead'), title: '' }) }, { limit: 5 });
  const out = await searchResources({ topic: 'DP', apiKey: 'k'.repeat(20), fetchImpl, cache, verify });
  assert.equal(out.items.length, 1);
  assert.equal(out.items[0].link, 'https://keep.example/a');
  assert.equal(cache.get('DP:en')?.length, 1);
});

test('searchResources: من غير verify النتايج زي ما هي (سلوك #148)', async () => {
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({ organic_results: [{ title: 'A', link: 'https://keep.example/a', snippet: '' }] }),
  });
  const out = await searchResources({ topic: 'DP', apiKey: 'k'.repeat(20), fetchImpl, cache: createResourcesCache() });
  assert.equal(out.items.length, 1);
  assert.equal(out.items[0].verified, undefined);
});

test('صفحة خطأ بعنوان معروف (Wikimedia Error / Just a moment) → مش متأكدين ومن غير عنوان', () => {
  const wiki = inspectHtml(page('Wikimedia Error'));
  assert.equal(wiki.ok, null);
  assert.equal(wiki.reason, 'error_page');
  assert.equal(wiki.title, '');
  const cf = inspectHtml(page('Just a moment...'));
  assert.equal(cf.ok, null);
});

test('عنوان «Error» لوحده بيتعامل كصفحة خطأ', () => {
  assert.equal(inspectHtml(page('Error')).reason, 'error_page');
});
