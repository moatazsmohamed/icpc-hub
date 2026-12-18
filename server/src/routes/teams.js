/**
 * الفرق: لوحة المدرب + الانضمام بكود الدعوة.
 *
 * الانضمام بيتم بمفتاح السيرفر بعد التحقق من كود الدعوة، لأن RLS بتمنع
 * أي مستخدم يضيف نفسه لفريق من غير دعوة (وده مقصود).
 *
 * GET /api/teams/mine هو اللي الواجهة بتستعمله: بيجيب الفريق اللي المستخدم
 * عضو فيه (أو بيدرّبه)، وبيرجّع معاه أرقام الأعضاء محسوبة من تسليماتهم
 * الفعلية (lib/teamStats.js) + ترتيب الفريق (lib/ranking.js).
 * الأرقام كلها مجمّعة: مفيش أي كود أو بيانات مسألة مخفية.
 */
import { teamSummary } from '../lib/teamView.js';
import { checkId } from '../lib/ids.js';
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { createTeamSchema, joinTeamSchema, parse } from '../lib/validate.js';
import { forbidden, notFound, conflict } from '../lib/errors.js';
import { teamActionLimiter } from '../lib/rateLimit.js';
import { requireAuth, isAdmin } from '../lib/auth.js';
import { captainBoard } from '../lib/contestLive.js';
import { log } from '../lib/logger.js';
import { buildTeamDashboard } from '../lib/teamStats.js';
import { teamLeaderboard } from '../lib/ranking.js';

export const teamsRouter = Router();

async function canViewTeam(user, teamId) {
  if (isAdmin(user)) return true;
  const { data: team } = await supabaseAdmin
    .from('teams')
    .select('coach_id')
    .eq('id', teamId)
    .maybeSingle();
  if (!team) return false;
  if (team.coach_id === user.id) return true;
  const { data: member } = await supabaseAdmin
    .from('team_members')
    .select('user_id')
    .eq('team_id', teamId)
    .eq('user_id', user.id)
    .maybeSingle();
  return Boolean(member);
}

/** دور المشاهد للفريق: مدرب الفريق وأدمن يشوفوا الكل، العضو العادي (طالب) يشوف نفسه بس. */
function viewerRoleFor(team, user) {
  if (isAdmin(user)) return 'admin';
  return team.coach_id === user.id ? 'coach' : 'member';
}

/** كل الأرقام اللي لوحة المدرب محتاجاها لفريق واحد. */
async function loadDashboard(team, viewer) {
  const viewerRole = viewerRoleFor(team, viewer);
  const [{ data: memberRows }, { data: coach }, { data: problems }] = await Promise.all([
    supabaseAdmin
      .from('team_members')
      .select('user_id, role, joined_at, user:users(id, name, handle)')
      .eq('team_id', team.id),
    supabaseAdmin.from('users').select('name').eq('id', team.coach_id).maybeSingle(),
    supabaseAdmin.from('problems').select('id, topic'),
  ]);

  const mappedMembers = (memberRows ?? []).map((row) => ({
    user_id: row.user_id,
    name: row.user?.name ?? 'عضو',
    handle: row.user?.handle ?? null,
    role: row.role,
    joined_at: row.joined_at,
  }));
  // الطالب العضو بياخد صفه هو بس: تسليمات وأداء زمايله بياناتهم الخاصة،
  // والمدرب/الأدمن بس اللي بيشوف الفريق كله. الفلترة هنا في السيرفر.
  const members = viewerRole === 'member' ? mappedMembers.filter((m) => m.user_id === viewer.id) : mappedMembers;
  const memberIds = members.map((m) => m.user_id);

  const { data: submissions } = memberIds.length
    ? await supabaseAdmin
        .from('submissions')
        .select('user_id, problem_id, verdict, created_at')
        .in('user_id', memberIds)
    : { data: [] };

  const dashboard = buildTeamDashboard({
    members,
    submissions: submissions ?? [],
    problems: problems ?? [],
  });

  const [{ data: allTeams }, { data: allMembers }, { data: accepted }] = await Promise.all([
    supabaseAdmin.from('teams').select('id'),
    supabaseAdmin.from('team_members').select('team_id, user_id'),
    supabaseAdmin.from('submissions').select('user_id, problem_id, verdict').eq('verdict', 'accepted').limit(5000),
  ]);

  const rank = teamLeaderboard({
    submissions: accepted ?? [],
    members: allMembers ?? [],
    teams: allTeams ?? [],
    teamId: team.id,
  });

  return {
    viewer_role: viewerRole,
    team: teamSummary({ team, coachName: coach?.name ?? null, viewerRole }),
    ...dashboard,
    totals: { ...dashboard.totals, rank: rank.rank, rank_total: rank.rank_total, team_solved: rank.solved },
  };
}

/** الفريق بتاعي — لازم يتسجل قبل /:id عشان مايتفسّرش كـ id. */
teamsRouter.get('/mine', requireAuth, async (req, res, next) => {
  try {
    // فريق بيدرّبه هو الأول (لو مدرب وعضو في فريق تاني، لوحته هي فريقه هو)،
    // وبعدها الفريق اللي هو عضو فيه كطالب.
    let team = null;
    const { data: owned } = await supabaseAdmin
      .from('teams')
      .select('id, name, university, coach_id, created_at, invite_code')
      .eq('coach_id', req.user.id)
      .limit(1)
      .maybeSingle();
    team = owned ?? null;

    if (!team) {
      const { data: membership } = await supabaseAdmin
        .from('team_members')
        .select('team_id')
        .eq('user_id', req.user.id)
        .limit(1)
        .maybeSingle();
      if (membership?.team_id) {
        const { data } = await supabaseAdmin
          .from('teams')
          .select('id, name, university, coach_id, created_at')
          .eq('id', membership.team_id)
          .maybeSingle();
        team = data;
      }
    }

    // 200 بقايمة فاضية بدل 404: «مفيش فريق» مش خطأ، والواجهة بتبني منه
    // شاشة الإنشاء بدل ما تعرض رسالة عطل.
    if (!team) {
      return res.json({
        empty: true,
        viewer_role: 'member',
        team: null,
        members: [],
        topics: [],
        mastery: {},
        alerts: [],
        weeklyActivity: [],
        stats: { solved: 0, total: 0, acceptance: 0, attempts: 0, streak: 0, rank: null },
        topicStats: [],
        totals: { solved: 0, total: 0, acceptance: 0, attempts: 0, streak: 0, rank: null, rank_total: null, team_solved: 0 },
      });
    }

    res.json(await loadDashboard(team, req.user));
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/teams/:id/live?contest=<id> — لوحة قائد الفريق أثناء المسابقة:
 * مين واقف على إيه، المسألة المصيدة، واقتراح إعادة توزيع. أعضاء الفريق بس.
 */
teamsRouter.get('/:id/live', requireAuth, async (req, res, next) => {
  try {
    const teamId = checkId(req.params.id, 'معرّف الفريق');
    if (!(await canViewTeam(req.user, teamId))) throw forbidden('مش عضو في الفريق ده');
    const rawContestId = String(req.query.contest ?? '').trim();
    if (!rawContestId) throw badRequest('محتاج رقم المسابقة');
    // المسابقة اللي في اللينك بتتقرأ كـ uuid؛ نص تاني كان بيوصل للداتابيز ويرجع 500.
    const contestId = checkId(rawContestId, 'معرّف المسابقة');

    const { data: memberRows, error: membersError } = await supabaseAdmin
      .from('team_members')
      .select('user_id, users (id, name)')
      .eq('team_id', teamId);
    if (membersError) throw membersError;

    const ids = (memberRows ?? []).map((m) => m.user_id);
    if (!ids.length) return res.json({ members: [], trap: null, coverage: [], advice: ['الفريق لسه من غير أعضاء.'] });

    const { data: subs, error: subsError } = await supabaseAdmin
      .from('submissions')
      .select('id, user_id, problem_id, verdict, created_at')
      .eq('contest_id', contestId)
      .in('user_id', ids)
      .order('created_at', { ascending: false })
      .limit(400);
    if (subsError) throw subsError;

    const board = captainBoard(subs ?? [], {
      members: (memberRows ?? []).map((m) => ({ id: m.user_id, name: m.users?.name ?? m.user_id })),
    });
    res.json({ contest_id: contestId, ...board });
  } catch (err) {
    next(err);
  }
});

teamsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const teamId = checkId(req.params.id, 'معرّف الفريق');
    if (!(await canViewTeam(req.user, teamId))) throw forbidden('مش عضو في الفريق ده');

    const { data: team, error } = await supabaseAdmin
      .from('teams')
      .select('id, name, university, coach_id, created_at')
      .eq('id', teamId)
      .maybeSingle();
    if (error) throw error;
    if (!team) throw notFound('الفريق مش موجود');

    res.json(await loadDashboard(team, req.user));
  } catch (err) {
    next(err);
  }
});

/**
 * الخروج من الفريق.
 *
 * ليه مسار سيرفر بدل ما العميل يمسح الصف بنفسه؟ لأن الـ authenticated مالوش
 * INSERT/UPDATE/DELETE على team_members خلاص (شوف 0002_rls.sql بند 6): لو
 * سيبنا DELETE للعميل، لازم نسيب سياسة عليها، وأي سياسة على الجدول ده بتفتح
 * باب تصعيد. كل الكتابة بقت من هنا بمفتاح السيرفر، وكل واحد بيشيل نفسه بس.
 */
/**
 * إنشاء فريق — أي مستخدم مسجّل (طالب أو مدرب أو أدمن).
 *
 * كان مدرب/أدمن بس، فأي طالب بيحاول يعمل فريق بياخد 403 — وده ميزة أساسية
 * في الهاكاثون: الطالب هو اللي بيعمل فريقه وبيوزّع كود الدعوة على زمايله.
 *
 * اللي بيفضل زي ما هو:
 *   • coach_id = المستخدم نفسه دايمًا (مفيش فريق باسم حد تاني).
 *   • فريق واحد للفرد: مالك فريق أو عضو فيه، مش الاتنين. التاني بيرجع 409
 *     عشان /teams/mine يفضل بيرجّع فريق واحد واضح.
 *   • لو اللي أنشأ مش مدرب/أدمن، بيتسجل في team_members كـ captain، وإلا
 *     الفريق يبقى من غير أعضاء ولوحة القائد تبقى فاضية.
 */
teamsRouter.post('/', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const body = parse(createTeamSchema, req.body);

    const { data: existing } = await supabaseAdmin
      .from('teams')
      .select('id, name')
      .eq('coach_id', req.user.id)
      .limit(1)
      .maybeSingle();
    if (existing) throw conflict('عندك فريق بالفعل');

    // عضو في فريق تاني؟ ما ينفعش يبقى مالك فريق وعضو في واحد تاني في نفس الوقت.
    const { data: membership } = await supabaseAdmin
      .from('team_members')
      .select('team_id')
      .eq('user_id', req.user.id)
      .limit(1)
      .maybeSingle();
    if (membership) throw conflict('إنت عضو في فريق بالفعل — سيب فريقك الحالي الأول');

    const { data, error } = await supabaseAdmin
      .from('teams')
      .insert({
        name: body.name,
        university: body.university ?? req.user.university ?? null,
        coach_id: req.user.id,
      })
      .select('id, name, university, invite_code, created_at')
      .maybeSingle();
    if (error) throw error;

    // الطالب اللي عمل الفريق بيبقى قائده. المدرب/الأدمن مش بينضم كعضو —
    // هو مدير الفريق من teams.coach_id، وعضويته كانت هتخلي الدور ملخبط.
    if (!['coach', 'admin'].includes(req.user.role)) {
      const { error: memberError } = await supabaseAdmin
        .from('team_members')
        .insert({ team_id: data.id, user_id: req.user.id, role: 'captain' });
      if (memberError) throw memberError;
    }

    log.info('team.created', { user_id: req.user.id, team_id: data.id, role: req.user.role });
    res.status(201).json({ team: data });
  } catch (err) {
    next(err);
  }
});

teamsRouter.post('/leave', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('team_members')
      .delete()
      .eq('user_id', req.user.id)
      .select('team_id');
    if (error) throw error;
    if (!data?.length) throw notFound('إنت مش عضو في أي فريق');

    log.info('team.left', { user_id: req.user.id, team_id: data[0].team_id });
    res.json({ left: true, team_id: data[0].team_id });
  } catch (err) {
    next(err);
  }
});

teamsRouter.post('/join', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const { invite_code } = parse(joinTeamSchema, req.body);

    const { data: team } = await supabaseAdmin
      .from('teams')
      .select('id, name, coach_id')
      .eq('invite_code', invite_code)
      .maybeSingle();
    if (!team) throw notFound('كود الدعوة غلط');

    // مدرب الفريق مش بينضم له كعضو (هو مديره من teams.coach_id)
    if (team.coach_id === req.user.id) throw conflict('إنت مدرب الفريق ده بالفعل');

    const { data: existing } = await supabaseAdmin
      .from('team_members')
      .select('team_id')
      .eq('team_id', team.id)
      .eq('user_id', req.user.id)
      .maybeSingle();
    if (existing) throw conflict('إنت عضو في الفريق ده بالفعل');

    // عضوية واحدة بس: /mine بيرجّع فريق واحد، فالانضمام التاني بيبقى غامض.
    // الطالب يسيب فريقه الحالي الأول (POST /leave) وبعدها ينضم.
    const { data: otherMembership } = await supabaseAdmin
      .from('team_members')
      .select('team_id')
      .eq('user_id', req.user.id)
      .limit(1)
      .maybeSingle();
    if (otherMembership) {
      throw conflict('إنت عضو في فريق بالفعل — سيب فريقك الحالي الأول وبعدها انضم');
    }

    const { error } = await supabaseAdmin
      .from('team_members')
      .insert({ team_id: team.id, user_id: req.user.id, role: 'member' });
    if (error) throw error;

    log.info('team.joined', { user_id: req.user.id, team_id: team.id });
    res.status(201).json({ team_id: team.id, team: team.name });
  } catch (err) {
    next(err);
  }
});
