/**
 * وضع الفريق: مسابقة داخلية بين أعضاء فريق واحد.
 *
 * ليه الراوتر ده منفصل عن routes/teams.js؟
 *   • teams.js بيدير الفريق نفسه (إنشاء، دعوة، لوحة المدرب).
 *   • هنا المسابقات الداخلية: إنشاؤها، عرضها، وترتيب أعضاء الفريق فيها.
 *
 * كل المسارات بتفترض إن فيه فريق واحد للمستخدم (نفس قاعدة teams.js: فريق
 * بيدرّبه الأول، وبعده الفريق اللي هو عضو فيه). أي حد مش في فريق بياخد 404
 * برسالة عربية واضحة.
 *
 * الخصوصية:
 *   • مسابقة الفريق بتتقرا من هنا بس، بمفتاح السيرفر، بعد فحص العضوية.
 *   • قبل البداية قايمة المسائل نفسها مابتخرجش للأعضاء (زي المسابقة العادية)،
 *     ومسائلها بتفضل مقفولة عليهم في البنك لحد البداية (lib/contestSeal.js).
 *   • الترتيب أرقام مجمّعة بس — مفيش أي كود أو بيانات مسألة مخفية.
 */
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, teamContestSchema } from '../lib/validate.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { requireAuth, isAdmin } from '../lib/auth.js';
import { teamActionLimiter } from '../lib/rateLimit.js';
import { log } from '../lib/logger.js';
import { SEALED_MESSAGE, isContestSealed } from '../lib/contestSeal.js';
import { buildTeamContestBoard, compareTeamTopics, contestCodes, teamContestStatus } from '../lib/teamMode.js';

export const teamContestsRouter = Router();

const MAX_DAYS_AHEAD = 60;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * فريق المستخدم ودوره فيه.
 * المدرب اللي بيدرّب فريق بياخده قبل عضويته كطالب في فريق تاني — نفس ترتيب
 * /api/teams/mine، عشان الصفحتين ما يعرضوش فريقين مختلفين لنفس الشخص.
 */
async function myTeamFor(user) {
  const { data: owned, error: ownedError } = await supabaseAdmin
    .from('teams')
    .select('id, name, university, coach_id, created_at')
    .eq('coach_id', user.id)
    .limit(1)
    .maybeSingle();
  if (ownedError) throw ownedError;
  if (owned) return { team: owned, role: 'coach' };

  const { data: membership, error: memberError } = await supabaseAdmin
    .from('team_members')
    .select('team_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (memberError) throw memberError;
  if (!membership?.team_id) return null;

  const { data: team, error: teamError } = await supabaseAdmin
    .from('teams')
    .select('id, name, university, coach_id, created_at')
    .eq('id', membership.team_id)
    .maybeSingle();
  if (teamError) throw teamError;
  if (!team) return null;
  return { team, role: 'member' };
}

/** الفريق اللي مسابقة معيّنة بتاعته، مع فحص إن المستخدم من حقه يشوفها. */
async function teamContestFor(user, contestId) {
  // id مش uuid = مسابقة مش موجودة، مش خطأ في السيرفر (Postgres بيرفضه بـ 500).
  if (!UUID_RE.test(String(contestId ?? ''))) throw notFound('مسابقة الفريق مش موجودة');
  const { data: contest, error } = await supabaseAdmin
    .from('contests')
    .select('id, slug, name, start_time, end_time, created_at, created_by, team_id, freeze_minutes')
    .eq('id', contestId)
    .maybeSingle();
  if (error) throw error;
  // مسابقة عادية (team_id = null) مش من شغل الراوتر ده
  if (!contest || !contest.team_id) throw notFound('مسابقة الفريق مش موجودة');

  const { data: team, error: teamError } = await supabaseAdmin
    .from('teams')
    .select('id, name, coach_id')
    .eq('id', contest.team_id)
    .maybeSingle();
  if (teamError) throw teamError;
  if (!team) throw notFound('مسابقة الفريق مش موجودة');

  if (isAdmin(user)) return { contest, team, role: 'admin' };
  if (team.coach_id === user.id) return { contest, team, role: 'coach' };

  const { data: membership, error: memberError } = await supabaseAdmin
    .from('team_members')
    .select('team_id')
    .eq('team_id', team.id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (memberError) throw memberError;
  if (!membership) throw forbidden('إنت مش عضو في الفريق ده');
  return { contest, team, role: 'member' };
}

function contestSummary(contest, problemCount = 0) {
  return {
    id: contest.id,
    slug: contest.slug,
    name: contest.name,
    start_time: contest.start_time,
    end_time: contest.end_time,
    status: teamContestStatus(contest),
    problem_count: problemCount,
    created_at: contest.created_at,
  };
}

/** مسابقة فريق جديدة — كود فريد، والمسائل بترتيب اختيار المدرب (A، B، C…). */
function newContestSlug() {
  return `team-${randomBytes(6).toString('hex')}`;
}

/**
 * GET /api/teams/contests — مسابقات فريقي (مدرب أو عضو).
 */
teamContestsRouter.get('/contests', requireAuth, async (req, res, next) => {
  try {
    const mine = await myTeamFor(req.user);
    if (!mine) throw notFound('إنت مش عضو في فريق');

    const { data: contests, error } = await supabaseAdmin
      .from('contests')
      .select('id, slug, name, start_time, end_time, created_at')
      .eq('team_id', mine.team.id)
      .order('start_time', { ascending: false })
      .limit(50);
    if (error) throw error;

    const ids = (contests ?? []).map((contest) => contest.id);
    const counts = new Map();
    if (ids.length) {
      const { data: links, error: linkError } = await supabaseAdmin
        .from('contest_problems')
        .select('contest_id')
        .in('contest_id', ids);
      if (linkError) throw linkError;
      for (const link of links ?? []) {
        counts.set(link.contest_id, (counts.get(link.contest_id) ?? 0) + 1);
      }
    }

    res.json({
      team: { id: mine.team.id, name: mine.team.name, role: isAdmin(req.user) ? 'admin' : mine.role },
      items: (contests ?? []).map((contest) => contestSummary(contest, counts.get(contest.id) ?? 0)),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/teams/contests — إنشاء مسابقة داخلية.
 * المدرب (أو الأدمن) بس. النهاية بتتحسب من المدة، والمسائل لازم تكون منشورة.
 */
teamContestsRouter.post('/contests', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const mine = await myTeamFor(req.user);
    if (!mine) throw notFound('إنت مش عضو في فريق');
    if (mine.role === 'member' && !isAdmin(req.user)) {
      throw forbidden('إنشاء مسابقات الفريق للمدرب بس');
    }

    const body = parse(teamContestSchema, req.body);
    const startMs = Date.parse(body.start_time);
    const endMs = startMs + body.duration_minutes * 60000;
    const now = Date.now();
    if (endMs <= now) throw badRequest('وقت المسابقة عدّى — اختار بداية جديدة');
    if (startMs > now + MAX_DAYS_AHEAD * 86400000) {
      throw badRequest('ميعاد البداية بعيد أوي — الحد 60 يوم');
    }

    // المسائل: لازم تكون موجودة ومنشورة، والترتيب زي ما المدرب اختار.
    const problemIds = [...new Set(body.problem_ids)];
    const { data: problems, error: problemError } = await supabaseAdmin
      .from('problems')
      .select('id, title, topic, is_published')
      .in('id', problemIds);
    if (problemError) throw problemError;
    const byId = new Map((problems ?? []).map((problem) => [problem.id, problem]));
    const missing = problemIds.filter((id) => !byId.get(id)?.is_published);
    if (missing.length) throw badRequest('فيه مسألة مش موجودة أو مش منشورة');

    const startIso = new Date(startMs).toISOString();
    const endIso = new Date(endMs).toISOString();

    // created_by = مدرب الفريق دايمًا، حتى لو الأدمن هو اللي أنشأ: ده بيخلي
    // صاحب المسابقة هو المسؤول عنها، والصلاحية الحقيقية بقت على team_id.
    const coachId = mine.team.coach_id;
    let contest = null;
    for (let attempt = 0; attempt < 3 && !contest; attempt += 1) {
      const { data, error } = await supabaseAdmin
        .from('contests')
        .insert({
          slug: newContestSlug(),
          name: body.name,
          start_time: startIso,
          end_time: endIso,
          freeze_minutes: 0,
          is_public: false,
          created_by: coachId,
          team_id: mine.team.id,
        })
        .select('id, slug, name, start_time, end_time, created_at')
        .maybeSingle();
      if (error) {
        if (error.code === '23505') continue; // تصادم slug نادر — جرّب كود تاني
        throw error;
      }
      contest = data;
    }
    if (!contest) throw conflict('مش قادرين نولّد كود للمسابقة، جرّب تاني');

    const rows = problemIds.map((problemId, index) => ({
      contest_id: contest.id,
      problem_id: problemId,
      code: contestCodes(problemIds.length)[index],
      ordinal: index + 1,
    }));
    const { error: linkError } = await supabaseAdmin.from('contest_problems').insert(rows);
    if (linkError) {
      // مسابقة من غير مسائل بتفضل قايمة فاضية مكسورة — بنشيلها كلها.
      await supabaseAdmin.from('contests').delete().eq('id', contest.id);
      throw linkError;
    }

    await supabaseAdmin.from('audit_log').insert({
      user_id: req.user.id,
      action: 'team_contest.created',
      target: contest.id,
      meta: { team_id: mine.team.id, problems: problemIds.length },
    });
    log.info('team_contest.created', {
      user_id: req.user.id,
      team_id: mine.team.id,
      contest_id: contest.id,
      problems: problemIds.length,
    });

    res.status(201).json({ contest: contestSummary(contest, rows.length) });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/teams/contests/:id — تفاصيل المسابقة + ترتيب الأعضاء + مقارنة المواضيع.
 */
teamContestsRouter.get('/contests/:id', requireAuth, async (req, res, next) => {
  try {
    const { contest, team, role } = await teamContestFor(req.user, req.params.id);

    const [{ data: memberRows, error: memberError }, { data: links, error: linkError }] = await Promise.all([
      supabaseAdmin
        .from('team_members')
        .select('user_id, role, joined_at, user:users(id, name, handle)')
        .eq('team_id', team.id),
      supabaseAdmin
        .from('contest_problems')
        .select('code, ordinal, problem:problems(id, slug, title, topic, difficulty, points)')
        .eq('contest_id', contest.id)
        .order('ordinal'),
    ]);
    if (memberError) throw memberError;
    if (linkError) throw linkError;

    const members = (memberRows ?? []).map((row) => ({
      user_id: row.user_id,
      name: row.user?.name ?? 'عضو',
      handle: row.user?.handle ?? null,
      role: row.role,
    }));
    const problems = (links ?? []).map((link) => ({
      code: link.code,
      ordinal: link.ordinal,
      problem_id: link.problem?.id,
      slug: link.problem?.slug,
      title: link.problem?.title,
      topic: link.problem?.topic,
      difficulty: link.problem?.difficulty,
      points: link.problem?.points,
    }));

    const memberIds = members.map((member) => member.user_id);
    const { data: submissions, error: submissionError } = memberIds.length
      ? await supabaseAdmin
          .from('submissions')
          .select('user_id, problem_id, verdict, created_at')
          .eq('contest_id', contest.id)
          .in('user_id', memberIds)
      : { data: [], error: null };
    if (submissionError) throw submissionError;

    const staff = role === 'coach' || role === 'admin';
    const sealed = isContestSealed(contest) && !staff;

    const board = buildTeamContestBoard({ contest, problems, members, submissions: submissions ?? [] });
    // قبل البداية: أسماء المواضيع نفسها تلميح (DP، Graphs…) — فمابتخرجش للاعبين.
    const topics = sealed
      ? { topics: [], rows: [], gaps: [] }
      : compareTeamTopics({ problems, members, submissions: submissions ?? [] });
    const mineRow = board.rows.find((row) => row.user_id === req.user.id) ?? null;

    const codeByProblem = new Map(problems.map((problem) => [problem.problem_id, problem.code]));
    const mine = (submissions ?? [])
      .filter((submission) => submission.user_id === req.user.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 50)
      .map((submission) => ({
        code: codeByProblem.get(submission.problem_id) ?? null,
        problem_id: submission.problem_id,
        verdict: submission.verdict,
        created_at: submission.created_at,
      }));

    res.json({
      team: { id: team.id, name: team.name, role, member_count: members.length },
      contest: {
        id: contest.id,
        slug: contest.slug,
        name: contest.name,
        start_time: contest.start_time,
        end_time: contest.end_time,
        status: teamContestStatus(contest),
        problem_count: problems.length,
        created_at: contest.created_at,
      },
      // قبل البداية: العضو بيشوف عدد المسائل بس. المدرب/الأدمن بيشوفوا كل حاجة.
      problems: sealed ? [] : problems,
      sealed,
      sealed_message: sealed ? SEALED_MESSAGE : null,
      board: {
        columns: board.columns,
        rows: board.rows.map((row) => ({ ...row, is_me: row.user_id === req.user.id })),
      },
      my_rank: mineRow ? { rank: mineRow.rank, solved: mineRow.solved, penalty: mineRow.penalty } : null,
      topics: { topics: topics.topics, rows: topics.rows, gaps: topics.gaps },
      my_submissions: mine,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/teams/contests/:id/cancel — إلغاء مسابقة لسه مابدأتش.
 * المدرب/الأدمن بس، وقبل البداية: مسابقة جارية ليها تسليمات، وحذفها بيضيّع
 * سجل حقيقي. بعد البداية بتفضل زي ما هي وتظهر في السجل.
 */
teamContestsRouter.post('/contests/:id/cancel', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const { contest, role } = await teamContestFor(req.user, req.params.id);
    if (role === 'member') throw forbidden('إلغاء المسابقة للمدرب بس');
    if (Date.now() >= new Date(contest.start_time).getTime()) {
      throw conflict('المسابقة بدأت خلاص — مش هتتلغي');
    }

    const { error } = await supabaseAdmin.from('contests').delete().eq('id', contest.id);
    if (error) throw error;

    await supabaseAdmin.from('audit_log').insert({
      user_id: req.user.id,
      action: 'team_contest.canceled',
      target: contest.id,
      meta: {},
    });
    log.info('team_contest.canceled', { user_id: req.user.id, contest_id: contest.id });

    res.json({ canceled: true, id: contest.id });
  } catch (err) {
    next(err);
  }
});
