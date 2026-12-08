import test from 'node:test';
import assert from 'node:assert/strict';
import { feedCutoffIso } from '../src/lib/contestFeed.js';

const contest = {
  start_time: '2026-12-08T10:00:00.000Z',
  end_time: '2026-12-08T12:00:00.000Z',
  freeze_minutes: 15,
};

test('غير الأدمن: القطع = نهاية المسابقة ناقص الـ freeze', () => {
  const iso = feedCutoffIso({ contest, isAdmin: false, now: new Date('2026-12-08T11:55:00.000Z') });
  assert.equal(iso, '2026-12-08T11:45:00.000Z');
});

test('الأدمن: مفيش قطع', () => {
  const iso = feedCutoffIso({ contest, isAdmin: true, now: new Date('2026-12-08T11:55:00.000Z') });
  assert.equal(iso, null);
});

test('بعد نهاية المسابقة القطع بيفضل ثابت (مابيتحركش مع الوقت)', () => {
  const a = feedCutoffIso({ contest, isAdmin: false, now: new Date('2026-12-08T12:30:00.000Z') });
  const b = feedCutoffIso({ contest, isAdmin: false, now: new Date('2026-12-08T18:00:00.000Z') });
  assert.equal(a, b);
});
