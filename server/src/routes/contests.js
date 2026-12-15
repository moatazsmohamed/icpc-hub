/**
 * المسابقات والـ scoreboard.
 * الـ scoreboard بيتحسب في السيرفر (service role) لأن الطالب مالوش صلاحية
 * يقرا تسليمات غيره — والـ RLS بتمنع ده عمدًا. النتيجة اللي بترجع للعميل
 * أرقام مجمّعة بس (عدد محلول + عقوبة + حالة كل مسألة)، مفيش أي كود.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { notFound } from '../lib/errors.js';
import { optionalAuth, requireAuth, isAdmin } from '../lib/auth.js';
import { computeScoreboard, formatMinutes, freezeActive } from '../lib/scoreboard.js';
import { remember } from '../lib/microCache.js';
import { canAccessContest, onlyParticipatingTeams } from '../lib/contestAccess.js';
import { SEALED_MESSAGE, isContestSealed } from '../lib/contestSeal.js';

export const contestsRouter = Router();

contestsRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    let builder = supabaseAdmin
      .from('contests')
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public')
      // مسابقات الفريق ليها صفحتها (/team-mode)، مش بتظهر في القايمة العامة.
      .is('team_id', null)
      .order('start_time', { ascending: false })
      .limit(50);
    // العامة للكل، والخاصة لصاحبها (المدرب) والأدمن — عشان صاحب المسابقة
    // الخاصة يشوفها في القايمة بدل ما تختفي عنه.
    if (!isAdmin(req.user) && req.user) builder = builder.or(`is_public.eq.true,created_by.eq.${req.user.id}`);
    else if (!isAdmin(req.user)) builder = builder.eq('is_public', true);

    const { data, error } = await builder;
    if (error) throw error;
    res.json({ items: data ?? [] });
  } catch (err) {
    next(err);
  }
});

async function loadContest(slug) {
  const { data: contest, error } = await supabaseAdmin
    .from('contests')
    .select('id, slug, name, start_time, end_time, freeze_minutes, is_public, created_by, team_id')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return contest;
}

contestsRouter.get('/:slug', optionalAuth, async (req, res, next) => {
  try {
    const contest = await loadContest(req.params.slug);
    if (!(await canAccessContest(supabaseAdmin, req.user, contest))) throw notFound('المسابقة مش موجودة');

    const { data: links, error } = await supabaseAdmin
      .from('contest_problems')
      .select('code, ordinal, problem:problems(id, slug, title, topic, difficulty, points)')
      .eq('contest_id', contest.id)
      .order('ordinal');
    if (error) throw error;

    let mine = [];
    if (req.user) {
      const { data } = await supabaseAdmin
        .from('submissions')
        .select('id, problem_id, verdict, points, created_at')
        .eq('contest_id', contest.id)
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false });
      mine = data ?? [];
    }

    // مسابقة لسه مابدأتش: صفحة المسابقة بتفتح، لكن قايمة المسائل ما بتخرجش
    // لحد غير الأدمن — وده المسار المجهول اللي كان بيسرّب المسائل قبل البداية.
    const sealed = isContestSealed(contest) && !isAdmin(req.user);

    // team_id معرّف داخلي للفريق، ومش محتاج يطلع في رد المسابقة — الأعضاء
    // بيعرفوا فريقهم من /api/teams، والـ id نفسه مالوش لازمة هنا.
    const { team_id: _teamId, ...contestView } = contest;

    res.json({
      contest: contestView,
      problems: sealed ? [] : (links ?? []).map((l) => ({ code: l.code, ...l.problem })),
      my_submissions: sealed ? [] : mine,
      sealed,
      sealed_message: sealed ? SEALED_MESSAGE : null,
    });
  } catch (err) {
    next(err);
  }
});

// الترتيب لمسابقة عامة متاح للزوار كمان (بيانات مجمّعة بس، زي الترتيب العام)،
// والمسابقة الخاصة بتفضل مقفولة: canAccessContest بيرفض الزائر عليها بـ 404.
contestsRouter.get('/:slug/scoreboard', optionalAuth, async (req, res, next) => {
  try {
    const contest = await loadContest(req.params.slug);
    if (!(await canAccessContest(supabaseAdmin, req.user, contest))) throw notFound('المسابقة مش موجودة');

    const viewerIsAdmin = isAdmin(req.user);
    const live = Date.now() < new Date(contest.end_time).getTime();
    // كاش قصير + dedupe: كل الطلبات المتزامنة لنفس المسابقة ونفس نوع المشاهد
    // بتتحسب مرة واحدة بدل ٤٠ مرة. الصلاحية بتتفحص فوق قبل الكاش كل مرة.
    // نوع المشاهد في مفتاح الكاش: الزائر بياخد نسخة من غير team_id، فلازم
    // تبقى منفصلة عن نسخة المسجّل — وإلا الكاش يسرّب له المعرّفات.
    const viewerKind = viewerIsAdmin ? 'admin' : req.user ? 'team' : 'guest';
    const payload = await remember(`scoreboard:${contest.id}:${viewerKind}:${live ? 'live' : 'ended'}`, async () => {
      const [{ data: links }, { data: teams }, { data: members }, { data: submissions }] = await Promise.all([
        supabaseAdmin
          .from('contest_problems')
          .select('code, problem_id')
          .eq('contest_id', contest.id)
          .order('ordinal'),
        supabaseAdmin.from('teams').select('id, name, university'),
        supabaseAdmin.from('team_members').select('team_id, user_id'),
        supabaseAdmin
          .from('submissions')
          .select('user_id, problem_id, verdict, created_at')
          .eq('contest_id', contest.id),
      ]);

      // الفرق اللي عندها تسليم في المسابقة دي بس — مش كل فرق المنصة.
      const contestTeams = onlyParticipatingTeams({
        teams: teams ?? [],
        members: members ?? [],
        submissions: submissions ?? [],
      });

      // أسماء المشاركين الأفراد — صفوف الـ scoreboard بتحتاجهم.
      const memberIds = new Set((members ?? []).map((m) => m.user_id));
      const soloIds = [...new Set((submissions ?? []).map((s) => s.user_id))].filter((id) => !memberIds.has(id));
      const { data: soloUsers } = soloIds.length
        ? await supabaseAdmin.from('users').select('id, name, handle').in('id', soloIds)
        : { data: [] };

      const rows = computeScoreboard({
        contest,
        problems: (links ?? []).map((l) => ({ code: l.code, problem_id: l.problem_id })),
        teams: contestTeams,
        members: members ?? [],
        submissions: submissions ?? [],
        users: soloUsers ?? [],
        isAdmin: viewerIsAdmin,
      });

      // تسليمات على مسائل المسابقة اتعملت من بنك المسائل (contest_id فاضي)
      // جوّه نافذة المسابقة. القرار: **مش** بتتحسب في الترتيب — بس بنقول
      // للزائر إن فيه تسليمات كده، عشان محدش يفتكر اللوحة فيها باج.
      const problemIds = (links ?? []).map((l) => l.problem_id);
      let unattributed = 0;
      if (problemIds.length) {
        const { count } = await supabaseAdmin
          .from('submissions')
          .select('id', { head: true, count: 'exact' })
          .in('problem_id', problemIds)
          .is('contest_id', null)
          .gte('created_at', contest.start_time)
          .lte('created_at', contest.end_time);
        unattributed = count ?? 0;
      }

      return {
        contest: { id: contest.id, name: contest.name, start_time: contest.start_time, end_time: contest.end_time },
        columns: (links ?? []).map((l) => l.code),
        unattributed,
        rows: rows.map((row) => {
          // الزائر ماياخدش team_id (معرّفات داخلية) — البيانات العامة للترتيب بس
          const { team_id, ...base } = row;
          return {
            ...(req.user ? row : base),
            cells: Object.fromEntries(
              Object.entries(row.cells).map(([code, cell]) => [
                code,
                { ...cell, display: cell.status === 'solved' ? formatMinutes(cell.time) : cell.attempts || '' },
              ]),
            ),
          };
        }),
        frozen: freezeActive({ contest }),
      };
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});
