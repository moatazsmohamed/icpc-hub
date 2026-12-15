/**
 * اختبارات التحدي المباشر.
 *
 * اللي بنتأكد منه هنا هو الحاجات اللي ماينفعش تتأكد بصريًا: مين بيكسب، والتايمر
 * بيمشي إزاي، ومين مسموح له ينضم/يلغي/ينسحب، وإن الرد مابيسربش بيانات.
 * كلها دوال نقية على صفوف — مفيش شبكة ولا داتابيز.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_DURATION_SECONDS,
  INVITE_TTL_MS,
  MAX_DURATION_SECONDS,
  MIN_DURATION_SECONDS,
  activeDuelOf,
  buildDuelView,
  canCancelDuel,
  canForfeitDuel,
  canJoinDuel,
  clampDuration,
  computeOutcome,
  duelClock,
  duelStandings,
  effectiveStatus,
  finishPatch,
  publicDuelRow,
  sideOf,
} from '../src/lib/duel.js';
import {
  createDuel,
  getDuel,
  listDuels,
  listDuelsForUser,
  resetDuelStore,
  updateDuel,
} from '../src/lib/duelStore.js';

const T = (iso) => new Date(iso).getTime();

const HOST = '11111111-1111-4111-8111-111111111111';
const GUEST = '22222222-2222-4222-8222-222222222222';
const PROBLEM = '33333333-3333-4333-8333-333333333333';

const baseDuel = (over = {}) => ({
  id: 'duel-1',
  problem_id: PROBLEM,
  host_id: HOST,
  guest_id: GUEST,
  status: 'active',
  duration_seconds: 900,
  created_at: '2026-12-15T11:00:00.000Z',
  started_at: '2026-12-15T11:00:10.000Z',
  ends_at: '2026-12-15T11:15:10.000Z',
  finished_at: null,
  winner_id: null,
  result: null,
  finished_reason: null,
  ...over,
});

const submission = (userId, verdict, iso, id = `${userId}-${iso}`) => ({
  id,
  user_id: userId,
  problem_id: PROBLEM,
  verdict,
  created_at: iso,
});

/* ============================ المدة والحالة ============================ */

test('مدة التحدي محصورة بين 3 دقايق وساعة', () => {
  assert.equal(clampDuration(5), MIN_DURATION_SECONDS);
  assert.equal(clampDuration(99999), MAX_DURATION_SECONDS);
  assert.equal(clampDuration(undefined), DEFAULT_DURATION_SECONDS);
  assert.equal(clampDuration('بكرة'), DEFAULT_DURATION_SECONDS);
  assert.equal(clampDuration(600), 600);
});

test('الحالة بتتغير بالوقت: مستني → شغال → خلص', () => {
  const waiting = baseDuel({ status: 'waiting', started_at: null, ends_at: null });
  const created = T(waiting.created_at);

  assert.equal(effectiveStatus(waiting, created + 1000), 'waiting');
  assert.equal(effectiveStatus(waiting, created + INVITE_TTL_MS + 1000), 'expired');

  const active = baseDuel();
  assert.equal(effectiveStatus(active, T('2026-12-15T11:10:00.000Z')), 'active');
  assert.equal(effectiveStatus(active, T('2026-12-15T11:15:10.000Z')), 'finished');

  assert.equal(effectiveStatus(baseDuel({ status: 'cancelled' })), 'cancelled');
  assert.equal(effectiveStatus(null), 'missing');
});

test('التايمر: اللي فات واللي فاضل من غير ما يبقوا سالبين', () => {
  const duel = baseDuel();
  const clock = duelClock(duel, T('2026-12-15T11:05:10.000Z'));
  assert.equal(clock.elapsedMs, 5 * 60 * 1000);
  assert.equal(clock.remainingMs, 10 * 60 * 1000);

  const late = duelClock(duel, T('2026-12-15T12:00:00.000Z'));
  assert.equal(late.remainingMs, 0);
});

/* ============================ الصلاحيات ============================ */

test('الانضمام: ممنوع لنفسك، وممنوع لو التحدي بدأ، والمدعو بس يدخل', () => {
  const open = baseDuel({ status: 'waiting', guest_id: null, started_at: null, ends_at: null });
  const now = T('2026-12-15T11:01:00.000Z');
  assert.equal(canJoinDuel({ duel: open, userId: GUEST, now }).ok, true);
  assert.equal(canJoinDuel({ duel: open, userId: HOST, now }).reason, 'already');
  assert.equal(canJoinDuel({ duel: open, userId: null, now }).reason, 'auth');

  const invited = { ...open, guest_id: GUEST };
  assert.equal(canJoinDuel({ duel: invited, userId: HOST, now }).ok, false);
  assert.equal(canJoinDuel({ duel: invited, userId: GUEST, now }).ok, true);

  const started = baseDuel();
  assert.equal(canJoinDuel({ duel: started, userId: 'someone-else', now }).reason, 'closed');
});

test('الإلغاء لصاحب التحدي بس، وقبل البداية', () => {
  const waiting = baseDuel({ status: 'waiting', started_at: null, ends_at: null });
  const now = T('2026-12-15T11:01:00.000Z');
  assert.equal(canCancelDuel({ duel: waiting, userId: HOST, now }).ok, true);
  assert.equal(canCancelDuel({ duel: waiting, userId: GUEST, now }).reason, 'host_only');
  assert.equal(canCancelDuel({ duel: baseDuel(), userId: HOST, now }).reason, 'closed');
});

test('الانسحاب للاعبين بس، والتحدي شغال', () => {
  const duel = baseDuel();
  const now = T('2026-12-15T11:05:00.000Z');
  assert.equal(canForfeitDuel({ duel, userId: HOST, now }).ok, true);
  assert.equal(canForfeitDuel({ duel, userId: GUEST, now }).ok, true);
  assert.equal(canForfeitDuel({ duel, userId: 'outsider', now }).reason, 'not_player');
  assert.equal(canForfeitDuel({ duel: baseDuel({ status: 'finished' }), userId: HOST, now }).reason, 'closed');
  assert.equal(sideOf(duel, HOST), 'host');
  assert.equal(sideOf(duel, GUEST), 'guest');
  assert.equal(sideOf(duel, 'x'), null);
});

/* ============================ الحسم ============================ */

test('أول قبول هو اللي بيكسب، والخطأ قبله مش بيأثر', () => {
  const duel = baseDuel();
  const outcome = computeOutcome({
    duel,
    now: T('2026-12-15T11:05:00.000Z'),
    submissions: [
      submission(GUEST, 'wrong_answer', '2026-12-15T11:02:00.000Z'),
      submission(HOST, 'accepted', '2026-12-15T11:04:00.000Z'),
      submission(GUEST, 'accepted', '2026-12-15T11:06:00.000Z'),
    ],
  });

  assert.equal(outcome.result, 'host');
  assert.equal(outcome.winnerId, HOST);
  assert.equal(outcome.solvedMs.host, 230 * 1000);
  assert.equal(outcome.solvedMs.guest, 350 * 1000);
  assert.equal(outcome.attempts.guest, 2);
  assert.equal(outcome.attempts.host, 1);
});

test('قبولين في نفس الملي ثانية = تعادل، مش قرار عشوائي', () => {
  const duel = baseDuel();
  const outcome = computeOutcome({
    duel,
    now: T('2026-12-15T11:05:00.000Z'),
    submissions: [
      submission(HOST, 'accepted', '2026-12-15T11:03:00.000Z'),
      submission(GUEST, 'accepted', '2026-12-15T11:03:00.000Z'),
    ],
  });
  assert.equal(outcome.result, 'draw');
  assert.equal(outcome.winnerId, null);
});

test('التحدي الشغال من غير قبول مالوش نتيجة لسه', () => {
  const outcome = computeOutcome({
    duel: baseDuel(),
    now: T('2026-12-15T11:05:00.000Z'),
    submissions: [submission(HOST, 'wrong_answer', '2026-12-15T11:02:00.000Z')],
  });
  assert.equal(outcome.status, 'active');
  assert.equal(outcome.result, null);
});

test('الوقت لما يخلص ومحدش قبل = تعادل', () => {
  const outcome = computeOutcome({
    duel: baseDuel(),
    now: T('2026-12-15T11:20:00.000Z'),
    submissions: [],
  });
  assert.equal(outcome.status, 'finished');
  assert.equal(outcome.result, 'draw');
  assert.equal(outcome.reason, 'timeout');
});

test('تسليم بره نافذة التحدي أو مسألة تانية مش بيتحسب', () => {
  const duel = baseDuel();
  const outcome = computeOutcome({
    duel,
    now: T('2026-12-15T11:05:00.000Z'),
    submissions: [
      submission(HOST, 'accepted', '2026-12-15T10:59:00.000Z'), // قبل البداية
      { ...submission(GUEST, 'accepted', '2026-12-15T11:02:00.000Z'), problem_id: 'other' },
      { ...submission('outsider', 'accepted', '2026-12-15T11:03:00.000Z') },
    ],
  });
  assert.equal(outcome.result, null);
  assert.equal(outcome.attempts.host, 0);
  assert.equal(outcome.attempts.guest, 0);
});

test('نتيجة الانسحاب المحفوظة بتغلب حساب التسليمات', () => {
  const duel = baseDuel({ status: 'finished', result: 'guest', winner_id: GUEST, finished_reason: 'forfeit' });
  const outcome = computeOutcome({
    duel,
    now: T('2026-12-15T11:05:00.000Z'),
    submissions: [submission(HOST, 'accepted', '2026-12-15T11:02:00.000Z')],
  });
  assert.equal(outcome.result, 'guest');
  assert.equal(outcome.winnerId, GUEST);
  assert.equal(outcome.reason, 'forfeit');
});

/* ============================ شكل الرد ============================ */

test('شكل الرد للواجهة: لاعبين وحالة بس، من غير أي بيانات خاصة', () => {
  const view = buildDuelView({
    duel: baseDuel(),
    problem: { id: PROBLEM, slug: 'two-sum', title: 'مجموع اتنين', difficulty: 'Easy', points: 100 },
    host: { id: HOST, handle: 'moataz', name: 'معتز', avatar_url: null },
    guest: { id: GUEST, handle: 'rival', name: 'الخصم', avatar_url: null },
    submissions: [submission(HOST, 'accepted', '2026-12-15T11:02:00.000Z')],
    now: T('2026-12-15T11:03:00.000Z'),
    meId: HOST,
  });

  assert.equal(view.status, 'active');
  assert.equal(view.result, 'host');
  assert.equal(view.me.side, 'host');
  assert.equal(view.players.length, 2);
  assert.equal(view.players[0].is_winner, true);
  assert.equal(view.players[0].me, true);
  assert.equal(view.players[1].solved, false);
  assert.equal(view.remaining_ms, 12 * 60 * 1000 + 10 * 1000);
  assert.equal(view.can_forfeit, true);
  assert.equal(view.can_join, false);

  const text = JSON.stringify(view);
  assert.ok(!text.includes('@'), 'الرد ماينفعش يحتوي إيميل');
  assert.ok(!/code|tests|email/i.test(text), 'الرد ماينفعش يحتوي كود أو تستات أو إيميل');
});

test('صف القايمة العامة بيوري الطرفين والمسألة', () => {
  const row = publicDuelRow({
    duel: baseDuel({ status: 'waiting', guest_id: null, started_at: null, ends_at: null }),
    problem: { id: PROBLEM, slug: 'two-sum', title: 'مجموع اتنين', difficulty: 'Easy' },
    host: { handle: 'moataz', name: 'معتز', avatar_url: null },
    now: T('2026-12-15T11:01:00.000Z'),
  });
  assert.equal(row.status, 'waiting');
  assert.equal(row.host.handle, 'moataz');
  assert.equal(row.guest, null);
  assert.equal(row.problem.slug, 'two-sum');
});

/* ============================ الترتيب ============================ */

test('ترتيب المتصدرين من التحديات المخلّصة', () => {
  const rows = duelStandings({
    now: T('2026-12-15T12:00:00.000Z'),
    duels: [
      baseDuel({ id: 'a', status: 'finished', result: 'host', winner_id: HOST }),
      baseDuel({ id: 'b', status: 'finished', result: 'host', winner_id: HOST }),
      baseDuel({ id: 'c', status: 'finished', result: 'guest', winner_id: GUEST }),
      baseDuel({ id: 'd', status: 'finished', result: 'draw' }),
      // شغال فعلاً (وقته لسه مخلصش) — مش بيتحسب في الترتيب
      baseDuel({ id: 'e', status: 'active', ends_at: '2026-12-15T12:30:00.000Z' }),
    ],
  });

  assert.equal(rows[0].user_id, HOST);
  assert.equal(rows[0].wins, 2);
  assert.equal(rows[0].losses, 1);
  assert.equal(rows[0].draws, 1);
  assert.equal(rows[0].points, 7);

  const guest = rows.find((row) => row.user_id === GUEST);
  assert.equal(guest.wins, 1);
  assert.equal(guest.draws, 1);
  assert.equal(guest.points, 4);
});

test('التحدي الشغال بيمنع فتح تحدي تاني لنفس اللاعب', () => {
  const active = baseDuel();
  const now = T('2026-12-15T11:05:00.000Z');
  assert.equal(activeDuelOf([active], HOST, now)?.id, 'duel-1');
  assert.equal(activeDuelOf([active], GUEST, now)?.id, 'duel-1');
  assert.equal(activeDuelOf([active], 'outsider', now), null);
  assert.equal(activeDuelOf([baseDuel({ status: 'finished', result: 'draw' })], HOST, now), null);
});

test('الدعوة المستنية مش بتعتبر اللاعب مشغول، والمدعو يقدر يدخل', () => {
  const invited = baseDuel({ status: 'waiting', guest_id: GUEST, started_at: null, ends_at: null });
  const now = T('2026-12-15T11:01:00.000Z');
  assert.equal(sideOf(invited, GUEST), null);
  assert.equal(activeDuelOf([invited], GUEST, now), null);
  assert.equal(canJoinDuel({ duel: invited, userId: GUEST, now }).ok, true);
});

/* ============================ التخزين ============================ */

test('تخزين الذاكرة: إنشاء، قراءة، تحديث مشروط، وقوايم', async () => {
  resetDuelStore();

  const created = await createDuel({
    problem_id: PROBLEM,
    host_id: HOST,
    guest_id: null,
    duration_seconds: 600,
    created_at: '2026-12-15T11:00:00.000Z',
  });
  assert.ok(created.id);
  assert.equal(created.status, 'waiting');

  const fetched = await getDuel(created.id);
  assert.equal(fetched.problem_id, PROBLEM);

  const joined = await updateDuel(created.id, { status: 'active', guest_id: GUEST }, { expectStatus: 'waiting' });
  assert.equal(joined.status, 'active');

  // الحالة اتغيرت، فتحديث مشروط بالحالة القديمة لازم يفشل
  const stale = await updateDuel(created.id, { status: 'cancelled' }, { expectStatus: 'waiting' });
  assert.equal(stale, null);

  const mine = await listDuelsForUser(GUEST, { statuses: ['active'] });
  assert.equal(mine.length, 1);

  const waiting = await listDuels({ statuses: ['waiting'] });
  assert.equal(waiting.length, 0);

  assert.equal(await getDuel('nope'), null);
  resetDuelStore();
});

test('باتش الإنهاء: بيتكتب مرة واحدة، وبنفس نتيجة الحساب', () => {
  const duel = baseDuel();
  const submissions = [submission(GUEST, 'accepted', '2026-12-15T11:04:00.000Z')];

  assert.equal(finishPatch({ duel, submissions, now: T('2026-12-15T11:05:00.000Z') }), null, 'لسه شغال');

  const patch = finishPatch({ duel, submissions, now: T('2026-12-15T11:16:00.000Z') });
  assert.equal(patch.status, 'finished');
  assert.equal(patch.result, 'guest');
  assert.equal(patch.winner_id, GUEST);
  assert.equal(patch.finished_reason, 'solved');
  assert.ok(patch.finished_at);

  // صف خلص خلاص: مفيش باتش تاني يتكتب عليه
  assert.equal(finishPatch({ duel: { ...duel, status: 'finished' }, submissions }), null);

  const timeoutPatch = finishPatch({ duel, submissions: [], now: T('2026-12-15T11:16:00.000Z') });
  assert.equal(timeoutPatch.result, 'draw');
  assert.equal(timeoutPatch.finished_reason, 'timeout');
});
