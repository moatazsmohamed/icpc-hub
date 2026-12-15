/**
 * اختبارات أدوات التحدي المباشر في الواجهة: التايمر، وترتيب اللاعبين،
 * ووصف النتيجة. كلها دوال نقية فبتتختبر في node عادي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DUEL_DURATIONS,
  duelTone,
  duelVerdict,
  formatClock,
  orderedPlayers,
  playerStateKey,
  progressPct,
} from './duel.js';

const view = (over = {}) => ({
  id: 'd1',
  status: 'active',
  duration_seconds: 900,
  elapsed_ms: 300000,
  remaining_ms: 600000,
  result: null,
  winner_id: null,
  players: [
    { id: 'h', side: 'host', handle: 'moataz', solved: false, solved_ms: null, attempts: 1, is_winner: false },
    { id: 'g', side: 'guest', handle: 'rival', solved: false, solved_ms: null, attempts: 0, is_winner: false },
  ],
  ...over,
});

test('التايمر بيتنسّق دقايق:ثواني، وبساعة لو عدّى ساعة', () => {
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(59000), '0:59');
  assert.equal(formatClock(605000), '10:05');
  assert.equal(formatClock(3661000), '1:01:01');
  assert.equal(formatClock(-500), '0:00');
  assert.equal(formatClock(undefined), '0:00');
});

test('الحالة بتدي نبرة عرض من غير وميض', () => {
  assert.equal(duelTone('active'), 'live');
  assert.equal(duelTone('waiting'), 'wait');
  assert.equal(duelTone('finished'), 'done');
  assert.equal(duelTone('cancelled'), 'muted');
  assert.equal(duelTone('expired'), 'muted');
});

test('اللاعبين بترتيب ثابت: صاحب التحدي الأول', () => {
  const players = orderedPlayers(view());
  assert.deepEqual(players.map((p) => p.handle), ['moataz', 'rival']);
  assert.deepEqual(orderedPlayers({ players: [] }), []);
  assert.deepEqual(orderedPlayers(null), []);
});

test('النتيجة من وجهة نظر المستخدم الحالي', () => {
  const hostWon = view({ result: 'host', winner_id: 'h', players: [
    { id: 'h', side: 'host', handle: 'moataz', is_winner: true },
    { id: 'g', side: 'guest', handle: 'rival', is_winner: false },
  ] });
  assert.equal(duelVerdict(hostWon, 'h').kind, 'win');
  assert.equal(duelVerdict(hostWon, 'g').kind, 'loss');
  assert.equal(duelVerdict(hostWon, 'h').winner.handle, 'moataz');

  assert.equal(duelVerdict(view({ result: 'draw' }), 'h').kind, 'draw');
  assert.equal(duelVerdict(view(), 'h'), null);
});

test('شريط التقدم محصور بين 0 و100', () => {
  assert.equal(progressPct(view()), 33);
  assert.equal(progressPct(view({ elapsed_ms: 0 })), 0);
  assert.equal(progressPct(view({ elapsed_ms: 99999999 })), 100);
  assert.equal(progressPct({ duration_seconds: 0 }), 0);
});

test('حالة اللاعب: حل / بيحل / لسه', () => {
  assert.equal(playerStateKey({ solved: true, solved_ms: 61000 }, view()), 'حلّها في {time}');
  assert.equal(playerStateKey({ solved: false, attempts: 0 }, view()), 'بيحل دلوقتي');
  assert.equal(playerStateKey({ solved: false, attempts: 2 }, view()), 'جرّب {n} مرة ولسه');
  assert.equal(playerStateKey({ solved: false, attempts: 0 }, view({ status: 'finished' })), 'مسلّمش حل صح');
  assert.equal(playerStateKey({ solved: false, attempts: 0 }, view({ status: 'waiting' })), 'مستني البداية');
});

test('مدد التحدي المعروضة كلها جوه حدود السيرفر', () => {
  assert.ok(DUEL_DURATIONS.length >= 3);
  for (const seconds of DUEL_DURATIONS) {
    assert.ok(seconds >= 180 && seconds <= 3600, `المدة ${seconds} بره الحدود`);
  }
});
