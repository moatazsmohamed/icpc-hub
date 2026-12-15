import test from 'node:test';
import assert from 'node:assert/strict';
import { createMetricsReporter, routeTag } from '../src/lib/metrics.js';

const okFetch = (calls) => async (url, opts) => {
  calls.push({ url, opts, body: JSON.parse(opts.body) });
  return { ok: true, status: 202 };
};

test('من غير مفتاح: مقفول ومفيش أي نداء', () => {
  const calls = [];
  const r = createMetricsReporter({ apiKey: '', fetchImpl: okFetch(calls) });
  assert.equal(r.enabled, false);
  assert.equal(r.record({ route: '/api/stats', method: 'GET', status: 200, durationMs: 12 }), false);
  assert.equal(calls.length, 0);
});

test('بمفتاح: بيبعت مدة الطلب + عدّاد على endpoint الصح', async () => {
  const calls = [];
  const r = createMetricsReporter({ apiKey: 'k'.repeat(20), fetchImpl: okFetch(calls), sampleRate: 1 });
  assert.equal(r.record({ route: '/api/stats', method: 'GET', status: 200, durationMs: 12.4 }), true);
  await new Promise((res) => setTimeout(res, 5));
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /https:\/\/api\.datadoghq\.com\/api\/v2\/series/);
  assert.equal(calls[0].opts.headers['DD-API-KEY'], 'k'.repeat(20));
  const names = calls[0].body.series.map((s) => s.metric);
  assert.deepEqual(names, ['icpc_hub.api.request_duration_ms', 'icpc_hub.api.requests']);
  assert.equal(calls[0].body.series[0].points[0].value, 12);
  assert.ok(calls[0].body.series[0].tags.includes('route:/api/stats'));
});

test('sampling: نسبة ٠ بتبعت صفر، ونسبة ١ بتبعت الكل', () => {
  const calls = [];
  const none = createMetricsReporter({ apiKey: 'k'.repeat(20), fetchImpl: okFetch(calls), sampleRate: 0, random: () => 0.5 });
  assert.equal(none.record({ route: '/x', method: 'GET', status: 200, durationMs: 1 }), false);
  const all = createMetricsReporter({ apiKey: 'k'.repeat(20), fetchImpl: okFetch(calls), sampleRate: 1, random: () => 0.5 });
  assert.equal(all.record({ route: '/x', method: 'GET', status: 200, durationMs: 1 }), true);
});

test('فشل الإرسال مش بيرمي ومش بيأثر على الطلب', async () => {
  const r = createMetricsReporter({
    apiKey: 'k'.repeat(20),
    sampleRate: 1,
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  assert.equal(r.record({ route: '/x', method: 'GET', status: 500, durationMs: 3 }), true);
  await new Promise((res) => setTimeout(res, 10));
});

test('routeTag: بيشيل الـids والـuuids عشان التاجات ما تنفجرش', () => {
  assert.equal(routeTag({ path: '/api/problems/0323deb9-ef42-4baa-ab91-39a427a4de4b' }), '/api/problems/:id');
  assert.equal(routeTag({ path: '/api/contests/123' }), '/api/contests/:n');
  assert.equal(routeTag({ baseUrl: '/api/graph', route: { path: '/next' } }), '/api/graph/next');
});

test('routeTag: مسار فيه فاصلة أو سطر جديد مايقدرش يزوّد تاجات', () => {
  // Datadog بتفصل التاجات بفاصلة: من غير التنضيف كان العميل يقدر يبعت
  // مسار زي `/api/x,env:production` ويضيف تاجات من عنده للوحة.
  const tag = routeTag({ path: '/api/x,env:production' });
  assert.equal(tag.includes(','), false);
  assert.equal(tag, '/api/x_env:production');
  const nl = routeTag({ path: '/api/a\nb' });
  assert.equal(nl.includes('\n'), false);
  assert.equal(routeTag({ path: '/api/ok' }), '/api/ok');
});
