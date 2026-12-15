/**
 * منطق التحدي المباشر (Live Duel) — دوال نقية، من غير أي I/O.
 *
 * الفكرة: اتنين متسابقين على نفس المسألة في نفس الوقت، وأول واحد يحل صح بيكسب.
 *
 * قاعدة الحسم كلها هنا وفي السيرفر: الفايز بيتحدد من تسليمات الداتابيز
 * (verdict = accepted) اللي اتعملت جوه نافذة التحدي، مش من أي حاجة بتبعت من
 * العميل. العميل بيقرا الحالة بس — عمره ما بيبعت نتيجة ولا وقت ولا فايز.
 *
 * ليه الدوال هنا نقية؟ عشان الحالة دي بالظبط (مين كسب، والتايمر خلص ولا لسه،
 * والتحدي مقفول ولا مفتوح) هي اللي بتتختبر من غير شبكة ولا داتابيز.
 */

/** الحالات المخزّنة في الداتابيز. */
export const DUEL_STATUSES = ['waiting', 'active', 'finished', 'cancelled'];

/** الحالات المشتقة اللي الواجهة بتشوفها (زيادة على المخزّنة). */
export const DUEL_VIEW_STATUSES = [...DUEL_STATUSES, 'expired'];

export const MIN_DURATION_SECONDS = 180; // 3 دقايق
export const MAX_DURATION_SECONDS = 3600; // ساعة
export const DEFAULT_DURATION_SECONDS = 900; // 15 دقيقة

/** الدعوة المفتوحة (تحدي مستني خصم) بتقفل لوحدها بعد نص ساعة. */
export const INVITE_TTL_MS = 30 * 60 * 1000;

/** أقصى عدد تسليمات بنقراه لحسم تحدي واحد (نافذة قصيرة، فالسقف احتياطي). */
export const MAX_DUEL_SUBMISSIONS = 40;

/** مدة التحدي من العميل بقت محدودة بين 3 دقايق وساعة. */
export function clampDuration(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_DURATION_SECONDS;
  return Math.min(MAX_DURATION_SECONDS, Math.max(MIN_DURATION_SECONDS, Math.round(n)));
}

const timeOf = (value) => {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
};

/**
 * طرف المستخدم في التحدي: host أو guest أو null.
 *
 * الضيف المدعو مش "طرف" غير لما التحدي يبدأ فعلاً — قبل كده هو مدعو بس،
 * ولسه يقدر يقبل أو يسيبها. من غير التفريق ده، الدعوة كانت هتمنعه يفتح
 * تحدي بنفسه وكأنه بيشارك بالفعل.
 */
export function sideOf(duel, userId) {
  if (!duel || !userId) return null;
  if (duel.host_id === userId) return 'host';
  if (duel.guest_id && duel.guest_id === userId) {
    if (duel.status === 'waiting' && !duel.started_at) return null;
    return 'guest';
  }
  return null;
}

export function isParticipant(duel, userId) {
  return sideOf(duel, userId) !== null;
}

/**
 * الحالة اللي الواجهة بتشوفها في اللحظة دي.
 *
 * التحدي الشغال بينتهي بالوقت حتى لو محدش كتب حاجة في الداتابيز — من غير كده
 * تحدي سايبه مفتوح كان هيفضل "شغال" للأبد، والتايمر في الواجهة يكذب.
 * والدعوة اللي مستنية خصم بتتقفل بعد INVITE_TTL_MS بدل ما تفضل معلّقة.
 */
export function effectiveStatus(duel, now = Date.now()) {
  if (!duel) return 'missing';
  const status = String(duel.status ?? '');

  if (status === 'finished' || status === 'cancelled') return status;

  if (status === 'active') {
    const ends = timeOf(duel.ends_at);
    if (ends === null) return 'active';
    return now >= ends ? 'finished' : 'active';
  }

  if (status === 'waiting') {
    const created = timeOf(duel.created_at);
    if (created === null) return 'waiting';
    return now - created > INVITE_TTL_MS ? 'expired' : 'waiting';
  }

  return 'unknown';
}

/** التايمر: بداية/نهاية/اللي فات/اللي فاضل — بالملي ثانية. */
export function duelClock(duel, now = Date.now()) {
  const start = timeOf(duel?.started_at);
  const end = timeOf(duel?.ends_at);
  return {
    startedAt: start,
    endsAt: end,
    elapsedMs: start === null ? 0 : Math.max(0, now - start),
    remainingMs: end === null ? 0 : Math.max(0, end - now),
    durationMs: start !== null && end !== null ? Math.max(0, end - start) : 0,
  };
}

/* ============================ الصلاحيات ============================ */

export function canJoinDuel({ duel, userId, now = Date.now() } = {}) {
  if (!duel) return { ok: false, reason: 'missing' };
  if (!userId) return { ok: false, reason: 'auth' };
  if (sideOf(duel, userId)) return { ok: false, reason: 'already' };
  if (effectiveStatus(duel, now) !== 'waiting') return { ok: false, reason: 'closed' };
  // تحدي بدعوة: الضيف اللي اتعيّن بس هو اللي يقدر يدخل
  if (duel.guest_id && duel.guest_id !== userId) return { ok: false, reason: 'invited' };
  return { ok: true };
}

export function canCancelDuel({ duel, userId, now = Date.now() } = {}) {
  if (!duel || !userId) return { ok: false, reason: 'auth' };
  if (duel.host_id !== userId) return { ok: false, reason: 'host_only' };
  if (effectiveStatus(duel, now) !== 'waiting') return { ok: false, reason: 'closed' };
  return { ok: true };
}

/** الانسحاب متاح للاعبين بس، والتحدي شغال. */
export function canForfeitDuel({ duel, userId, now = Date.now() } = {}) {
  if (!duel || !userId) return { ok: false, reason: 'auth' };
  if (!isParticipant(duel, userId)) return { ok: false, reason: 'not_player' };
  if (effectiveStatus(duel, now) !== 'active') return { ok: false, reason: 'closed' };
  return { ok: true };
}

/* ============================ حسم النتيجة ============================ */

/**
 * تسليمات التحدي: نفس المسألة، واحد من اللاعبين، جوه نافذة التحدي، ومش pending.
 *
 * القطع بالوقت على `created_at` (وقت التسليم نفسه) مش وقت التصحيح — تسليم
 * اتبعت قبل ما التايمر يخلص وقراره جه بعده بثانية يفضل محسوب للاعب، وده
 * اللي المتسابق بيتوقعه.
 */
export function duelSubmissions({ duel, submissions = [] } = {}) {
  const players = [duel?.host_id, duel?.guest_id].filter(Boolean);
  const from = timeOf(duel?.started_at);
  const to = timeOf(duel?.ends_at);

  return (submissions ?? [])
    .filter((row) => {
      if (!row || row.problem_id !== duel?.problem_id) return false;
      if (!players.includes(row.user_id)) return false;
      if (row.verdict === 'pending') return false;
      const at = timeOf(row.created_at);
      if (at === null) return false;
      if (from !== null && at < from) return false;
      if (to !== null && at > to) return false;
      return true;
    })
    .sort((a, b) => timeOf(a.created_at) - timeOf(b.created_at));
}

/**
 * نتيجة التحدي: مين كسب وإمتى.
 *
 * - أول قبول (accepted) بالترتيب الزمني هو اللي بيكسب.
 * - لو الاتنين قبلوا في نفس الملي ثانية بالظبط = تعادل (مش قرار عشوائي).
 * - التحدي اللي وقته خلص ومحدش قبل = تعادل.
 * - التحدي الشغال لسه = مفيش نتيجة (null) — الواجهة بتفضل تستنى.
 * - نتيجة محفوظة في الصف (انسحاب مثلًا) بتغلب أي حساب، عشان الانسحاب مش
 *   بيبان من التسليمات.
 */
export function computeOutcome({ duel, submissions = [], now = Date.now() } = {}) {
  const status = effectiveStatus(duel, now);
  const rows = duelSubmissions({ duel, submissions });
  const start = timeOf(duel?.started_at);

  const accepted = rows.filter((row) => row.verdict === 'accepted');
  const first = accepted[0] ?? null;
  const second = accepted[1] ?? null;
  const tie = Boolean(first && second && timeOf(first.created_at) === timeOf(second.created_at));

  const solvedMs = (userId) => {
    const row = accepted.find((item) => item.user_id === userId);
    if (!row || start === null) return null;
    return Math.max(0, timeOf(row.created_at) - start);
  };

  let result = null;
  let winnerId = null;
  if (first && !tie) {
    winnerId = first.user_id;
    result = winnerId === duel?.host_id ? 'host' : 'guest';
  } else if (first && tie) {
    result = 'draw';
  } else if (status === 'finished') {
    result = 'draw';
  }

  // نتيجة محفوظة (انسحاب / إلغاء إداري) هي الحقيقة
  if (duel?.result) {
    result = duel.result;
    winnerId = duel.winner_id ?? null;
  }

  return {
    status,
    result,
    winnerId,
    reason: duel?.finished_reason ?? (result === 'draw' && !first ? 'timeout' : result ? 'solved' : null),
    firstAcceptedAt: first ? first.created_at : null,
    solvedMs: { host: solvedMs(duel?.host_id), guest: solvedMs(duel?.guest_id) },
    attempts: {
      host: rows.filter((row) => row.user_id === duel?.host_id).length,
      guest: rows.filter((row) => row.user_id === duel?.guest_id).length,
    },
    lastVerdict: {
      host: [...rows].reverse().find((row) => row.user_id === duel?.host_id)?.verdict ?? null,
      guest: [...rows].reverse().find((row) => row.user_id === duel?.guest_id)?.verdict ?? null,
    },
  };
}

/**
 * الباتش اللي بيتكتب لما وقت التحدي يخلص (أو null لو لسه شغال).
 *
 * الراوتر بيكتب الباتش ده على الصف مرة واحدة. الفصل هنا عشان القرار
 * (نثبّت ولا لأ، وإيه النتيجة) يتختبر من غير داتابيز.
 */
export function finishPatch({ duel, submissions = [], now = Date.now() } = {}) {
  if (!duel || duel.status !== 'active') return null;
  if (effectiveStatus(duel, now) !== 'finished') return null;

  const outcome = computeOutcome({ duel, submissions, now });
  return {
    status: 'finished',
    finished_at: new Date(now).toISOString(),
    result: outcome.result ?? 'draw',
    winner_id: outcome.winnerId ?? null,
    finished_reason: outcome.reason ?? 'timeout',
  };
}

/* ============================ شكل الرد ============================ */

const publicPlayer = (user, side) =>
  user
    ? { side, id: user.id, handle: user.handle ?? null, name: user.name ?? null, avatar_url: user.avatar_url ?? null }
    : null;

/**
 * الشكل اللي الواجهة بتقراه (وبتـpoll عليه). بيحتوي على اللي العرض محتاجه بس:
 * مفيش إيميلات، مفيش أكواد، مفيش تستات.
 */
export function buildDuelView({
  duel,
  problem = null,
  host = null,
  guest = null,
  submissions = [],
  now = Date.now(),
  meId = null,
} = {}) {
  const outcome = computeOutcome({ duel, submissions, now });
  const clock = duelClock(duel, now);
  const meSide = sideOf(duel, meId);

  const players = [
    publicPlayer(host, 'host'),
    publicPlayer(guest, 'guest'),
  ].filter(Boolean);

  for (const player of players) {
    player.solved = outcome.solvedMs[player.side] !== null;
    player.solved_ms = outcome.solvedMs[player.side];
    player.attempts = outcome.attempts[player.side] ?? 0;
    player.last_verdict = outcome.lastVerdict[player.side] ?? null;
    player.is_winner = outcome.winnerId !== null && outcome.winnerId === player.id;
    player.me = meId !== null && meId === player.id;
  }

  return {
    id: duel.id,
    status: outcome.status,
    problem: problem
      ? {
          id: problem.id,
          slug: problem.slug ?? null,
          title: problem.title ?? null,
          difficulty: problem.difficulty ?? null,
          points: problem.points ?? null,
        }
      : null,
    duration_seconds: duel.duration_seconds ?? DEFAULT_DURATION_SECONDS,
    created_at: duel.created_at ?? null,
    started_at: duel.started_at ?? null,
    ends_at: duel.ends_at ?? null,
    finished_at: duel.finished_at ?? null,
    result: outcome.result,
    winner_id: outcome.winnerId,
    finished_reason: outcome.reason,
    first_accepted_at: outcome.firstAcceptedAt,
    elapsed_ms: clock.elapsedMs,
    remaining_ms: clock.remainingMs,
    players,
    me: { id: meId ?? null, side: meSide },
    can_join: canJoinDuel({ duel, userId: meId, now }).ok,
    can_cancel: canCancelDuel({ duel, userId: meId, now }).ok,
    can_forfeit: canForfeitDuel({ duel, userId: meId, now }).ok,
  };
}

/** صف مختصر لقايمة التحديات المفتوحة. */
export function publicDuelRow({ duel, problem = null, host = null, guest = null, now = Date.now() }) {
  const status = effectiveStatus(duel, now);
  return {
    id: duel.id,
    status,
    duration_seconds: duel.duration_seconds ?? DEFAULT_DURATION_SECONDS,
    created_at: duel.created_at ?? null,
    ends_at: duel.ends_at ?? null,
    problem: problem ? { id: problem.id, slug: problem.slug ?? null, title: problem.title ?? null, difficulty: problem.difficulty ?? null } : null,
    host: host ? { handle: host.handle ?? null, name: host.name ?? null, avatar_url: host.avatar_url ?? null } : null,
    guest: guest ? { handle: guest.handle ?? null, name: guest.name ?? null, avatar_url: guest.avatar_url ?? null } : null,
    result: duel.result ?? null,
  };
}

/**
 * ترتيب المتصدرين من التحديات المخلّصة: انتصارات، بعدها تعادلات، وأقل خسائر.
 * دالة نقية على صفوف التحديات — الأسماء بتتجاب في الراوتر.
 */
export function duelStandings({ duels = [], now = Date.now() } = {}) {
  const table = new Map();
  const ensure = (id) => {
    if (!id) return null;
    if (!table.has(id)) table.set(id, { user_id: id, wins: 0, losses: 0, draws: 0, duels: 0 });
    return table.get(id);
  };

  for (const duel of duels) {
    if (!duel) continue;
    if (effectiveStatus(duel, now) !== 'finished') continue;
    const host = ensure(duel.host_id);
    const guest = ensure(duel.guest_id);
    if (host) host.duels += 1;
    if (guest) guest.duels += 1;

    if (duel.result === 'host' && host) host.wins += 1;
    else if (duel.result === 'guest' && guest) guest.wins += 1;
    else {
      if (host) host.draws += 1;
      if (guest) guest.draws += 1;
    }
    if (duel.result === 'host' && guest) guest.losses += 1;
    if (duel.result === 'guest' && host) host.losses += 1;
  }

  return [...table.values()]
    .map((row) => ({ ...row, points: row.wins * 3 + row.draws }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.losses - b.losses || String(a.user_id).localeCompare(String(b.user_id)));
}

/** هل المستخدم عنده تحدي شغال أو مستني بالفعل؟ (منع التكديس) */
export function activeDuelOf(duels = [], userId, now = Date.now()) {
  if (!userId) return null;
  return (
    (duels ?? []).find((duel) => {
      if (!isParticipant(duel, userId)) return false;
      const status = effectiveStatus(duel, now);
      return status === 'waiting' || status === 'active';
    }) ?? null
  );
}
