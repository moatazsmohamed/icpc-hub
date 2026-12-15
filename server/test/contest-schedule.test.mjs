import test from 'node:test';
import assert from 'node:assert/strict';
import {
  phaseOf,
  planSync,
  reminderMessage,
  resultMessage,
  DEFAULT_REMINDER_LEAD_MINUTES,
} from '../src/lib/contestSchedule.js';

const T = (iso) => new Date(iso).getTime();

const CONTEST = {
  id: 'c1',
  title: 'جولة تدريب',
  start_time: '2026-12-16T16:00:00.000Z',
  end_time: '2026-12-16T21:00:00.000Z',
  is_public: false,
  reminder_sent_at: null,
  result_sent_at: null,
};

test('المرحلة بتتحدد من الوقت بالظبط', () => {
  assert.equal(phaseOf(CONTEST, T('2026-12-16T15:59:00.000Z')), 'upcoming');
  assert.equal(phaseOf(CONTEST, T('2026-12-16T16:00:00.000Z')), 'running');
  assert.equal(phaseOf(CONTEST, T('2026-12-16T20:59:59.000Z')), 'running');
  assert.equal(phaseOf(CONTEST, T('2026-12-16T21:00:00.000Z')), 'ended');
});

test('مواعيد مش صالحة مبتكسرش الخطة', () => {
  assert.equal(phaseOf({ start_time: null, end_time: null }, Date.now()), 'invalid');
  const plan = planSync({ contests: [{ id: 'x', start_time: 'بكرة', end_time: 'بكرة' }] });
  assert.equal(plan.skipped.length, 1);
  assert.equal(plan.open.length, 0);
});

test('مسابقة خاصة بتبدأ مبتتنشرش لوحدها — بتفضل خاصة', () => {
  const plan = planSync({ contests: [CONTEST], now: T('2026-12-16T16:00:30.000Z') });
  assert.equal(plan.open.length, 0);
  assert.equal(plan.skipped.length, 1);
  assert.match(plan.skipped[0].reason, /خاصة/);
});

test('مسابقة منشورة أصلًا مش بتتفتح تاني', () => {
  const plan = planSync({
    contests: [{ ...CONTEST, is_public: true }],
    now: T('2026-12-16T16:05:00.000Z'),
  });
  assert.equal(plan.open.length, 0);
});

test('مسابقة خلصت ولسه مش منشورة مش بتتفتح بأثر رجعي', () => {
  const plan = planSync({ contests: [CONTEST], now: T('2026-12-16T21:05:00.000Z') });
  assert.equal(plan.open.length, 0);
  assert.equal(plan.seal.length, 1);
});

test('تذكير واحد قبل البداية بالوقت المتظبط', () => {
  const now = T('2026-12-16T15:35:00.000Z'); // فاضل ٢٥ دقيقة
  const plan = planSync({ contests: [CONTEST], now });
  assert.equal(plan.reminders.length, 1);
  assert.equal(plan.reminders[0].minutes_until_start, 25);
  assert.ok(DEFAULT_REMINDER_LEAD_MINUTES >= 25);
});

test('قبل النافذة بمدة كبيرة مفيش تذكير', () => {
  const plan = planSync({ contests: [CONTEST], now: T('2026-12-16T10:00:00.000Z') });
  assert.equal(plan.reminders.length, 0);
});

test('التذكير مش بيتكرر لو اتبعت', () => {
  const plan = planSync({
    contests: [{ ...CONTEST, reminder_sent_at: '2026-12-16T15:35:00.000Z' }],
    now: T('2026-12-16T15:40:00.000Z'),
  });
  assert.equal(plan.reminders.length, 0);
});

test('بعد النهاية: قفل + نتيجة مرة واحدة', () => {
  const now = T('2026-12-16T21:10:00.000Z');
  const plan = planSync({ contests: [CONTEST], now });
  assert.equal(plan.seal.length, 1);
  assert.equal(plan.results.length, 1);

  const again = planSync({
    contests: [{ ...CONTEST, result_sent_at: '2026-12-16T21:10:00.000Z' }],
    now,
  });
  assert.equal(again.results.length, 0);
});

test('نصوص التذكير والنتيجة فيها اسم المسابقة والرابط', () => {
  const r = reminderMessage(CONTEST, { siteUrl: 'https://icpc-hub.vercel.app' });
  assert.match(r.subject, /جولة تدريب/);
  assert.match(r.text, /https:\/\/icpc-hub\.vercel\.app/);

  const s = resultMessage(CONTEST, { scoreboardUrl: 'https://icpc-hub.vercel.app/leaderboard' });
  assert.match(s.subject, /جولة تدريب/);
  assert.match(s.text, /leaderboard/);
});
