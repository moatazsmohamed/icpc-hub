import test from 'node:test';
import assert from 'node:assert/strict';

import { durationParts, durationPhrase } from './duration.js';

test('durationParts: 6119 دقيقة = ٤ أيام و٥ ساعات و٥٩ دقيقة', () => {
  assert.deepEqual(durationParts(6119), { days: 4, hours: 5, mins: 59 });
  assert.deepEqual(durationParts(0), { days: 0, hours: 0, mins: 0 });
  assert.deepEqual(durationParts(undefined), { days: 0, hours: 0, mins: 0 });
});

test('العربي: قواعد العدد الصح (١ / ٢ / ٣–١٠ / ١١+)', () => {
  assert.equal(durationPhrase(102 * 60), '4 أيام و6 ساعات');
  assert.equal(durationPhrase(1440), 'يوم واحد');
  assert.equal(durationPhrase(2 * 1440), 'يومان');
  assert.equal(durationPhrase(11 * 1440), '11 يوم');
  assert.equal(durationPhrase(2 * 60), 'ساعتان');
  assert.equal(durationPhrase(45), '45 دقيقة');
});

test('الإنجليزي: صيغة طبيعية', () => {
  assert.equal(durationPhrase(102 * 60, 'en'), '4 days and 6 hours');
  assert.equal(durationPhrase(1440, 'en'), '1 day');
  assert.equal(durationPhrase(45, 'en'), '45 minutes');
});

test('صفحة المسابقة مابتعرضش «102 ساعات» ولا «6119 دقيقة»', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../pages/LiveContest.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /مدة \{h\} ساعات/, 'لسه بيقول «مدة 102 ساعات»');
  assert.doesNotMatch(src, /'من \{n\} دقيقة'/, 'لسه بيقول «من 6119 دقيقة»');
  assert.match(src, /durationPhrase\(contest\.durationMinutes/);
});

test('ساعة البداية بتترجم قبل ما تتحط في الجملة (مش «6:00 م» في إنجليزي)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../pages/LiveContest.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\{ start: startLabel,/, 'لسه بيمرّر «6:00 م» زي ما هو');
  assert.match(src, /\{ start: t\(startLabel\),/);
});
