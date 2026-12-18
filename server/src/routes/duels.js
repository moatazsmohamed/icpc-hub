/**
 * /api/duels — التحدي المباشر (Live Duel).
 *
 * اتنين متسابقين على نفس المسألة في نفس الوقت، وأول واحد يحل صح بيكسب.
 *
 * الأمان والحسم:
 *   • الفايز والنتيجة بيتحددوا في السيرفر من تسليمات الداتابيز (verdict =
 *     accepted) جوه نافذة التحدي. العميل بيقرا حالة بس — مفيش أي حقل بيبعت
 *     نتيجة ولا وقت ولا فايز.
 *   • كل العمليات الكتابية محتاجة تسجيل دخول + حد معدل، والانضمام والإلغاء
 *     والانسحاب بيتفلتروا بدوال نقية في lib/duel.js.
 *   • المسألة لازم تكون منشورة ومش مقفولة بمسابقة لسه مابدأتش (نفس قاعدة
 *     البنك) — من غير كده التحدي كان بيبقى باب خلفي لتسليم مسألة مقفولة.
 *   • الرد بيحتوي على handle واسم بس: مفيش إيميلات ولا أكواد ولا تستات.
 *
 * التحديث اللحظي في الواجهة = poll قصير على GET /:id (نفس نمط المحاكاة
 * الحية في الموقع)، والبـ poll بيقف لوحده أول ما التحدي يخلص.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, createDuelSchema, duelListSchema } from '../lib/validate.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { checkId } from '../lib/ids.js';
import { requireAuth, optionalAuth, isAdmin } from '../lib/auth.js';
import { duelLimiter } from '../lib/rateLimit.js';
import { log } from '../lib/logger.js';
import { SEALED_MESSAGE, loadSealedProblemIds, problemSealDecision } from '../lib/contestSeal.js';
import {
  MAX_DUEL_SUBMISSIONS,
  activeDuelOf,
  buildDuelView,
  canCancelDuel,
  canForfeitDuel,
  canJoinDuel,
  clampDuration,
  finishPatch,
  duelStandings,
  effectiveStatus,
  publicDuelRow,
  sideOf,
} from '../lib/duel.js';
import { createDuel, getDuel, listDuels, listDuelsForUser, updateDuel } from '../lib/duelStore.js';

export const duelsRouter = Router();

const USER_COLUMNS = 'id, handle, name, avatar_url';
const PROBLEM_COLUMNS = 'id, slug, title, difficulty, points';

const HANDLE_RE = /^[a-zA-Z0-9_]{3,32}$/;

/** جلب المستخدمين المطلوبين مرة واحدة، ومعاهم map بالـ id. */
async function loadUsers(ids) {
  const unique = [...new Set((ids ?? []).filter(Boolean))];
  if (!unique.length) return new Map();
  const { data, error } = await supabaseAdmin.from('users').select(USER_COLUMNS).in('id', unique);
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.id, row]));
}

async function loadProblem(problemId) {
  if (!problemId) return null;
  const { data, error } = await supabaseAdmin
    .from('problems')
    .select(PROBLEM_COLUMNS)
    .eq('id', problemId)
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/**
 * تسليمات التحدي من الداتابيز: نفس المسألة، اللاعبين الاتنين، وجوه النافذة.
 * السقف احتياطي — النافذة 15 دقيقة افتراضيًا فالأربعين صف كفاية بمراحل.
 */
async function loadDuelSubmissions(duel) {
  const players = [duel.host_id, duel.guest_id].filter(Boolean);
  if (!players.length || !duel.started_at) return [];
  const { data, error } = await supabaseAdmin
    .from('submissions')
    .select('id, user_id, problem_id, verdict, created_at')
    .eq('problem_id', duel.problem_id)
    .in('user_id', players)
    .gte('created_at', duel.started_at)
    .order('created_at', { ascending: true })
    .limit(MAX_DUEL_SUBMISSIONS);
  if (error) throw error;
  return data ?? [];
}

/**
 * لو الوقت خلص والتحدي لسه متسجل 'active'، بنثبّت النتيجة مرة واحدة.
 * الشرط على الحالة الحالية (expectStatus) بيمنع كتابتين متضاربتين من طلبين
 * واصلين في نفس اللحظة.
 */
async function settleIfFinished(duel, submissions, now = Date.now()) {
  const patch = finishPatch({ duel, submissions, now });
  if (!patch) return duel;

  const updated = await updateDuel(duel.id, patch, { expectStatus: 'active' });
  if (updated) {
    log.info('duel.finished', { duel_id: duel.id, result: updated.result, reason: updated.finished_reason });
    return updated;
  }
  // حد تاني ثبّت النتيجة قبلنا — بنقرا النسخة الصح
  return (await getDuel(duel.id)) ?? duel;
}

/** تفاصيل التحدي بشكل الواجهة (مع الصلاحيات بالنسبة للمستخدم الحالي). */
async function duelPayload(duel, { meId = null, now = Date.now() } = {}) {
  const [problem, users, submissions] = await Promise.all([
    loadProblem(duel.problem_id),
    loadUsers([duel.host_id, duel.guest_id]),
    loadDuelSubmissions(duel),
  ]);
  const settled = await settleIfFinished(duel, submissions, now);
  return buildDuelView({
    duel: settled,
    problem,
    host: users.get(settled.host_id) ?? null,
    guest: users.get(settled.guest_id) ?? null,
    submissions,
    now,
    meId,
  });
}

/* ============================ الترتيب ============================ */

/**
 * ترتيب المتصدرين: بيتحسب من التحديات المخلّصة نفسها (مش عدّاد مكتوب)،
 * فأي تصحيح لنتيجة تحدي بينعكس هنا تلقائيًا.
 */
duelsRouter.get('/leaderboard', async (_req, res, next) => {
  try {
    const finished = await listDuels({ statuses: ['finished'], limit: 200 });
    const standings = duelStandings({ duels: finished });
    const users = await loadUsers(standings.map((row) => row.user_id));

    const rows = standings
      .map((row) => {
        const user = users.get(row.user_id);
        if (!user) return null;
        return {
          handle: user.handle ?? null,
          name: user.name ?? null,
          avatar_url: user.avatar_url ?? null,
          wins: row.wins,
          losses: row.losses,
          draws: row.draws,
          duels: row.duels,
          points: row.points,
        };
      })
      .filter(Boolean)
      .slice(0, 20);

    res.json({ rows, total: rows.length });
  } catch (err) {
    next(err);
  }
});

/* ============================ القراءة ============================ */

duelsRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const query = parse(duelListSchema, req.query);
    const now = Date.now();

    let duels;
    if (query.scope === 'mine') {
      if (!req.user) return res.json({ items: [], scope: 'mine' });
      duels = await listDuelsForUser(req.user.id, { limit: query.limit });
    } else if (query.scope === 'finished') {
      duels = await listDuels({ statuses: ['finished'], limit: query.limit });
    } else if (query.scope === 'active') {
      duels = await listDuels({ statuses: ['active'], limit: query.limit });
    } else {
      // المفتوحة للعموم: اللي مستنية أي خصم بس. التحدي المدعو لشخص معيّن
      // بيظهر لصاحبه في "تحدياتي"، مش في القايمة العامة.
      duels = (await listDuels({ statuses: ['waiting'], limit: 50 })).filter((duel) => !duel.guest_id);
    }

    // الحالة المحسوبة (منتهية/متسربة) بتفلتر من القايمة بدل ما تظهر غلط
    const visible = duels.filter((duel) => {
      const status = effectiveStatus(duel, now);
      if (query.scope === 'open') return status === 'waiting';
      if (query.scope === 'active') return status === 'active';
      return true;
    });

    const [users, problems] = await Promise.all([
      loadUsers(visible.flatMap((duel) => [duel.host_id, duel.guest_id])),
      (async () => {
        const ids = [...new Set(visible.map((duel) => duel.problem_id).filter(Boolean))];
        if (!ids.length) return new Map();
        const { data, error } = await supabaseAdmin.from('problems').select(PROBLEM_COLUMNS).in('id', ids);
        if (error) throw error;
        return new Map((data ?? []).map((row) => [row.id, row]));
      })(),
    ]);

    const items = visible
      .slice(0, query.limit)
      .map((duel) =>
        publicDuelRow({
          duel,
          problem: problems.get(duel.problem_id) ?? null,
          host: users.get(duel.host_id) ?? null,
          guest: users.get(duel.guest_id) ?? null,
          now,
        }),
      );

    res.json({ items, scope: query.scope });
  } catch (err) {
    next(err);
  }
});

duelsRouter.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const duel = await getDuel(checkId(req.params.id, 'معرّف التحدي'));
    if (!duel) throw notFound('التحدي مش موجود');
    const payload = await duelPayload(duel, { meId: req.user?.id ?? null });
    res.json({ duel: payload });
  } catch (err) {
    next(err);
  }
});

/* ============================ الإنشاء ============================ */

duelsRouter.post('/', requireAuth, duelLimiter, async (req, res, next) => {
  try {
    const body = parse(createDuelSchema, req.body);

    const { data: problem, error: problemError } = await supabaseAdmin
      .from('problems')
      .select('id, is_published')
      .eq('id', body.problem_id)
      .maybeSingle();
    if (problemError) throw problemError;
    if (!problem || !problem.is_published) throw notFound('المسألة مش موجودة');

    // نفس قاعدة البنك: مسألة مسابقة لسه مابدأتش ممنوعة، وإلا التحدي يبقى
    // طريق ملتوٍ لتسليم مسألة مقفولة.
    if (!isAdmin(req.user)) {
      const sealedIds = await loadSealedProblemIds(supabaseAdmin);
      if (problemSealDecision({ problemId: problem.id, sealedIds }).sealed) throw forbidden(SEALED_MESSAGE);
    }

    // تحدي واحد شغال في المرة: مفيش تكديس تحديات مفتوحة
    const mine = await listDuelsForUser(req.user.id, { statuses: ['waiting', 'active'], limit: 20 });
    if (activeDuelOf(mine, req.user.id)) {
      throw conflict('عندك تحدي شغال بالفعل. خلّصه أو الغيه قبل ما تفتح واحد جديد.');
    }

    let guestId = null;
    if (body.opponent_handle) {
      const handle = body.opponent_handle.toLowerCase();
      if (!HANDLE_RE.test(handle)) throw badRequest('الـ handle غير صالح');

      const { data: opponent, error: opponentError } = await supabaseAdmin
        .from('users')
        .select('id, handle')
        .ilike('handle', handle)
        .maybeSingle();
      if (opponentError) throw opponentError;
      if (!opponent) throw notFound('مفيش طالب بالـ handle ده');
      if (opponent.id === req.user.id) throw badRequest('مش ممكن تتحدى نفسك');

      const theirs = await listDuelsForUser(opponent.id, { statuses: ['waiting', 'active'], limit: 20 });
      if (activeDuelOf(theirs, opponent.id)) {
        throw conflict('اللاعب ده عنده تحدي شغال دلوقتي. جرّب حد تاني أو افتح تحدي مفتوح.');
      }
      guestId = opponent.id;
    }

    const duel = await createDuel({
      problem_id: problem.id,
      host_id: req.user.id,
      guest_id: guestId,
      status: 'waiting',
      duration_seconds: clampDuration(body.duration_seconds),
      created_at: new Date().toISOString(),
    });

    log.info('duel.created', { duel_id: duel.id, host_id: req.user.id, guest_id: guestId, problem_id: problem.id });

    const payload = await duelPayload(duel, { meId: req.user.id });
    res.status(201).json({ duel: payload });
  } catch (err) {
    next(err);
  }
});

/* ============================ الانضمام ============================ */

duelsRouter.post('/:id/join', requireAuth, duelLimiter, async (req, res, next) => {
  try {
    const duel = await getDuel(checkId(req.params.id, 'معرّف التحدي'));
    if (!duel) throw notFound('التحدي مش موجود');

    const now = Date.now();
    const check = canJoinDuel({ duel, userId: req.user.id, now });
    if (!check.ok) {
      if (check.reason === 'already') throw conflict('انت طرف في التحدي ده بالفعل');
      if (check.reason === 'invited') throw forbidden('التحدي ده لداعي معيّن');
      throw conflict('التحدي ده مش مفتوح للانضمام دلوقتي');
    }

    // اللاعب مش ممكن يكون في تحديين في نفس الوقت
    const mine = await listDuelsForUser(req.user.id, { statuses: ['waiting', 'active'], limit: 20 });
    const busy = activeDuelOf(mine.filter((row) => row.id !== duel.id), req.user.id, now);
    if (busy) throw conflict('عندك تحدي شغال بالفعل. خلّصه أو الغيه قبل ما تدخل تحدي جديد.');

    const startedAt = new Date(now);
    const endsAt = new Date(now + clampDuration(duel.duration_seconds) * 1000);

    const updated = await updateDuel(
      duel.id,
      {
        guest_id: req.user.id,
        status: 'active',
        started_at: startedAt.toISOString(),
        ends_at: endsAt.toISOString(),
      },
      { expectStatus: 'waiting' },
    );
    if (!updated) throw conflict('حد تاني دخل التحدي ده في نفس اللحظة');

    log.info('duel.joined', { duel_id: duel.id, guest_id: req.user.id });

    const payload = await duelPayload(updated, { meId: req.user.id });
    res.json({ duel: payload });
  } catch (err) {
    next(err);
  }
});

/* ============================ الإلغاء ============================ */

duelsRouter.post('/:id/cancel', requireAuth, duelLimiter, async (req, res, next) => {
  try {
    const duel = await getDuel(checkId(req.params.id, 'معرّف التحدي'));
    if (!duel) throw notFound('التحدي مش موجود');

    const now = Date.now();
    const check = canCancelDuel({ duel, userId: req.user.id, now });
    if (!check.ok) {
      if (check.reason === 'host_only') throw forbidden('صاحب التحدي بس هو اللي يلغيه');
      throw conflict('التحدي بدأ، مش ممكن يتلغي. لو عايز تنسحب استخدم الانسحاب.');
    }

    const updated = await updateDuel(
      duel.id,
      {
        status: 'cancelled',
        finished_at: new Date(now).toISOString(),
        finished_reason: 'cancelled',
        result: null,
        winner_id: null,
      },
      { expectStatus: 'waiting' },
    );
    if (!updated) throw conflict('التحدي اتغيّر قبل ما نلغي. حدّث الصفحة.');

    log.info('duel.cancelled', { duel_id: duel.id, host_id: req.user.id });
    const payload = await duelPayload(updated, { meId: req.user.id });
    res.json({ duel: payload });
  } catch (err) {
    next(err);
  }
});

/* ============================ الانسحاب ============================ */

duelsRouter.post('/:id/forfeit', requireAuth, duelLimiter, async (req, res, next) => {
  try {
    const duel = await getDuel(checkId(req.params.id, 'معرّف التحدي'));
    if (!duel) throw notFound('التحدي مش موجود');

    const now = Date.now();
    const check = canForfeitDuel({ duel, userId: req.user.id, now });
    if (!check.ok) {
      if (check.reason === 'not_player') throw forbidden('انت مش لاعب في التحدي ده');
      throw conflict('التحدي مش شغال دلوقتي');
    }

    const mySide = sideOf(duel, req.user.id);
    const otherSide = mySide === 'host' ? 'guest' : 'host';
    const winnerId = mySide === 'host' ? duel.guest_id : duel.host_id;

    const updated = await updateDuel(
      duel.id,
      {
        status: 'finished',
        finished_at: new Date(now).toISOString(),
        result: otherSide,
        winner_id: winnerId ?? null,
        finished_reason: 'forfeit',
      },
      { expectStatus: 'active' },
    );
    if (!updated) throw conflict('التحدي اتغيّر قبل ما ننسحب. حدّث الصفحة.');

    log.info('duel.forfeit', { duel_id: duel.id, user_id: req.user.id });
    const payload = await duelPayload(updated, { meId: req.user.id });
    res.json({ duel: payload });
  } catch (err) {
    next(err);
  }
});
